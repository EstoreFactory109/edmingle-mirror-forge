import { describe, test, expect, beforeAll, afterAll } from 'vitest';
import express, { type Express } from 'express';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';

/**
 * Course `hidden` / `hidden_from` visibility — ISOLATED integration test.
 *
 * Runs the REAL Express routes in-process against an ephemeral
 * mongodb-memory-server (no real DB, no network), so the actual Mongo queries
 * and route gates are exercised — not just the pure helpers. It asserts what
 * ADMIN, STUDENT, TRAINER, and ANONYMOUS viewers actually receive from:
 *   - GET /course/all-course        (catalogue list query)
 *   - GET /course/course-by-id/:id  (detail access gate)
 *   - GET /trainer/courses          (trainer list — server-side filtered)
 *   - GET /trainer/courses/count    (trainer count — must match the list)
 *   - GET /trainer/courses/:id      (trainer detail gate)
 *
 * hidden_from semantics (only when hidden === true; admin always sees):
 *   'all'      -> only admin
 *   'students' -> admin + trainers
 *   'trainers' -> admin + students
 *   (missing)  -> treated as 'all' (legacy / backward-compat)
 */

let mongo: MongoMemoryServer;
let app: Express;

let Course: typeof import('@/models/Courses/course.model').default;
let Profile: typeof import('@/models/Profile/profile.model').default;
let AuthTokens: typeof import('@/utils/tokens').AuthTokens;

// Seeded course ids by key, and role tokens.
const id: Record<string, string> = {};
const token: Record<'admin' | 'student' | 'trainer', string> = {} as any;
let trainerId: string;

const bearer = (t?: string) => (t ? { Authorization: `Bearer ${t}` } : {});

beforeAll(async () => {
  process.env.JSON_WEB_TOKEN_SECRET = process.env.JSON_WEB_TOKEN_SECRET || 'test-jwt-secret';
  // The catalogue controller mints a pagination "next token" when it returns courses.
  process.env.JSON_WEB_NEXTTOKEN_SECRET = process.env.JSON_WEB_NEXTTOKEN_SECRET || 'test-next-secret';

  mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());

  const courseRoutes = (await import('@/routes/course/course.routes')).default;
  const trainerRoutes = (await import('@/routes/trainer/trainer-courses.routes')).default;
  Course = (await import('@/models/Courses/course.model')).default;
  Profile = (await import('@/models/Profile/profile.model')).default;
  AuthTokens = (await import('@/utils/tokens')).AuthTokens;

  app = express();
  app.use(cookieParser());
  app.use(express.json());
  app.use('/course', courseRoutes);
  app.use('/trainer/courses', trainerRoutes);

  // --- seed the three role accounts ---
  const mk = async (role: 'admin' | 'student' | 'trainer', n: number) => {
    const p = await Profile.create({
      first_name: `${role}xx`,
      last_name: 'Tester',
      email: `${role}@vis.test`,
      phone: `900000010${n}`,
      role,
      password: 'Test@12345',
      verified: true, // required for students
    });
    token[role] = new AuthTokens({ userId: String(p._id), email: p.email }).generateAccessToken() as string;
    return p;
  };
  await mk('admin', 1);
  await mk('student', 2);
  const trainer = await mk('trainer', 3);
  trainerId = String(trainer._id);

  // --- seed courses spanning every hidden/hidden_from combination ---
  const base = { description: 'desc', duration_hours: 1, types: 'live' as const, trainers: [trainer._id] };
  const seed = async (key: string, extra: Record<string, any>) => {
    const c = await Course.create({ title: key, ...base, ...extra });
    id[key] = String(c._id);
  };

  await seed('pub', { is_published: true, hidden: false });
  await seed('hidAll', { is_published: true, hidden: true, hidden_from: 'all' });
  await seed('hidStudents', { is_published: true, hidden: true, hidden_from: 'students' });
  await seed('hidTrainers', { is_published: true, hidden: true, hidden_from: 'trainers' });
  await seed('draft', { is_published: false, hidden: false });

  // Legacy hidden course: hidden=true with NO hidden_from -> must behave as 'all'.
  // Insert raw so the schema default doesn't backfill hidden_from.
  const legacy = await Course.collection.insertOne({
    title: 'legacyHidden',
    description: 'desc',
    duration_hours: 1,
    types: 'live',
    trainers: [trainer._id],
    is_published: true,
    hidden: true,
    // no hidden_from
  } as any);
  id['legacyHidden'] = String(legacy.insertedId);
});

afterAll(async () => {
  await mongoose.disconnect();
  if (mongo) await mongo.stop();
});

// Titles present in a /course/all-course response.
const listTitles = async (roleToken?: string): Promise<string[]> => {
  const res = await request(app).get('/course/all-course').set(bearer(roleToken));
  expect(res.status, res.text).toBe(200);
  return (res.body?.data?.courses ?? []).map((c: any) => c.title).sort();
};

describe('Course catalogue — GET /course/all-course (public: no hidden courses)', () => {
  test('anonymous (public) sees only published, non-hidden courses', async () => {
    expect(await listTitles()).toEqual(['pub']);
  });

  test('student sees only published, non-hidden courses (hidden ones live in their panel)', async () => {
    expect(await listTitles(token.student)).toEqual(['pub']);
  });

  test('trainer on the public catalogue also sees only non-hidden (assigned hidden courses are in /trainer/courses)', async () => {
    expect(await listTitles(token.trainer)).toEqual(['pub']);
  });

  test('admin sees everything, including drafts and every hidden course', async () => {
    expect(await listTitles(token.admin)).toEqual(
      ['draft', 'hidAll', 'hidStudents', 'hidTrainers', 'legacyHidden', 'pub'].sort(),
    );
  });
});

describe('Course detail gate — GET /course/course-by-id/:id', () => {
  const get = (key: string, roleToken?: string) =>
    request(app).get(`/course/course-by-id/${id[key]}`).set(bearer(roleToken));

  test('student: visible course + trainers-hidden course open; students-hidden/all/legacy/draft 404', async () => {
    expect((await get('pub', token.student)).status).toBe(200);
    expect((await get('hidTrainers', token.student)).status).toBe(200); // visible to students
    expect((await get('hidStudents', token.student)).status).toBe(404);
    expect((await get('hidAll', token.student)).status).toBe(404);
    expect((await get('legacyHidden', token.student)).status).toBe(404); // legacy => 'all'
    expect((await get('draft', token.student)).status).toBe(404); // unpublished
  });

  test('anonymous matches the student audience', async () => {
    expect((await get('hidTrainers')).status).toBe(200);
    expect((await get('hidStudents')).status).toBe(404);
    expect((await get('hidAll')).status).toBe(404);
  });

  test('admin can open every course, including hidden and draft', async () => {
    for (const key of ['pub', 'hidAll', 'hidStudents', 'hidTrainers', 'legacyHidden', 'draft']) {
      expect((await get(key, token.admin)).status, key).toBe(200);
    }
  });
});

describe('Trainer list/count/detail (server-side hidden_from enforcement)', () => {
  test('GET /trainer/courses excludes courses hidden from trainers', async () => {
    const res = await request(app).get('/trainer/courses').set(bearer(token.trainer));
    expect(res.status, res.text).toBe(200);
    const titles = (res.body?.data ?? []).map((c: any) => c.title).sort();
    // assigned, not hidden-from-trainer: pub + hidStudents + draft (list has no published filter)
    expect(titles).toEqual(['draft', 'hidStudents', 'pub']);
    expect(titles).not.toContain('hidTrainers');
    expect(titles).not.toContain('hidAll');
    expect(titles).not.toContain('legacyHidden');
  });

  test('GET /trainer/courses/count matches the filtered list', async () => {
    const res = await request(app).get('/trainer/courses/count').set(bearer(token.trainer));
    expect(res.status, res.text).toBe(200);
    expect(res.body?.data?.count).toBe(3);
  });

  test('GET /trainer/courses/:id 404s a course hidden from trainers, allows a students-hidden one', async () => {
    const open = await request(app).get(`/trainer/courses/${id['hidStudents']}`).set(bearer(token.trainer));
    expect(open.status, open.text).toBe(200);

    for (const key of ['hidTrainers', 'hidAll', 'legacyHidden']) {
      const blocked = await request(app).get(`/trainer/courses/${id[key]}`).set(bearer(token.trainer));
      expect(blocked.status, key).toBe(404);
    }
  });
});
