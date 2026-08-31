import { describe, test, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import express, { type Express } from 'express';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';

/**
 * Student batch (time-slot) selection — ISOLATED integration test.
 *
 * Runs the REAL Express routes in-process against an ephemeral
 * mongodb-memory-server, covering:
 *   - POST /batch/join-batch/:batchId  (student self-service slot pick)
 *   - PUT  /batch/update-batch/:id     (now staff-only)
 *
 * Background: students used to select a slot by PUT-ing a whole `students`
 * array to the admin update-batch route. That route only checked that the caller
 * was authenticated, so any student could rewrite any roster, and two students
 * picking at once clobbered each other (read-modify-write, last write wins).
 *
 * The roster is the ONLY record of which slot a student attends — reminders are
 * driven off it — so re-selecting must MOVE a student between batches of the
 * same course rather than leaving them on both.
 */

let mongo: MongoMemoryServer;
let app: Express;

let Course: typeof import('@/models/Courses/course.model').default;
let Batch: typeof import('@/models/Courses/batches.model').default;
let Profile: typeof import('@/models/Profile/profile.model').default;
let Enrollment: typeof import('@/models/EnrollmentAndStudentManagement/enrollments.model').default;
let AuthTokens: typeof import('@/utils/tokens').AuthTokens;

const token: Record<'admin' | 'student' | 'other', string> = {} as any;
const userId: Record<'admin' | 'student' | 'other', string> = {} as any;
let courseId: string;
let otherCourseId: string;

const bearer = (t?: string) => (t ? { Authorization: `Bearer ${t}` } : {});

// Batches validate start_date as today-or-future on create.
const future = (days: number) => new Date(Date.now() + days * 86400000);

const makeBatch = async (opts: { course?: string; title: string; max?: number; students?: string[] }) =>
    Batch.create({
        course_id: opts.course ?? courseId,
        title: opts.title,
        start_date: future(1),
        end_date: future(120),
        max_students: opts.max ?? 30,
        students: opts.students ?? [],
    });

const enroll = async (student: string, course: string, extra: Record<string, any> = {}) =>
    Enrollment.create({
        student_id: student,
        course_id: course,
        status: 'active',
        payment_status: 'paid',
        ...extra,
    });

const rosterOf = async (id: any) =>
    ((await Batch.findById(id).select('students'))?.students ?? []).map(String);

beforeAll(async () => {
    process.env.JSON_WEB_TOKEN_SECRET = process.env.JSON_WEB_TOKEN_SECRET || 'test-jwt-secret';

    mongo = await MongoMemoryServer.create();
    await mongoose.connect(mongo.getUri());

    const batchRoutes = (await import('@/routes/batch/batch.routes')).default;
    Course = (await import('@/models/Courses/course.model')).default;
    Batch = (await import('@/models/Courses/batches.model')).default;
    Profile = (await import('@/models/Profile/profile.model')).default;
    Enrollment = (await import('@/models/EnrollmentAndStudentManagement/enrollments.model')).default;
    AuthTokens = (await import('@/utils/tokens')).AuthTokens;

    app = express();
    app.use(cookieParser());
    app.use(express.json());
    app.use('/batch', batchRoutes);

    const mk = async (role: 'admin' | 'student' | 'other', n: number) => {
        const p = await Profile.create({
            first_name: `${role}xx`,
            last_name: 'Tester',
            email: `${role}@join.test`,
            phone: `900000020${n}`,
            role: role === 'other' ? 'student' : role,
            password: 'Test@12345',
            verified: true,
        });
        userId[role] = String(p._id);
        token[role] = new AuthTokens({ userId: String(p._id), email: p.email }).generateAccessToken() as string;
    };
    await mk('admin', 1);
    await mk('student', 2);
    await mk('other', 3);

    const base = { description: 'desc', duration_hours: 1, is_published: true };
    courseId = String((await Course.create({ title: 'Webinar Course', types: 'webinar', ...base }))._id);
    otherCourseId = String((await Course.create({ title: 'Another Course', types: 'live', ...base }))._id);
});

afterAll(async () => {
    await mongoose.disconnect();
    if (mongo) await mongo.stop();
});

beforeEach(async () => {
    await Batch.deleteMany({});
    await Enrollment.deleteMany({});
});

describe('POST /batch/join-batch/:batchId', () => {
    test('a paid, active student joins a batch and lands on its roster', async () => {
        const batch = await makeBatch({ title: '9 AM' });
        await enroll(userId.student, courseId);

        const res = await request(app)
            .post(`/batch/join-batch/${batch._id}`)
            .set(bearer(token.student));

        expect(res.status, res.text).toBe(200);
        expect(await rosterOf(batch._id)).toEqual([userId.student]);
    });

    test('re-selecting MOVES the student instead of leaving them on both slots', async () => {
        const nine = await makeBatch({ title: '9 AM' });
        const two = await makeBatch({ title: '2 PM' });
        await enroll(userId.student, courseId);

        await request(app).post(`/batch/join-batch/${nine._id}`).set(bearer(token.student)).expect(200);
        await request(app).post(`/batch/join-batch/${two._id}`).set(bearer(token.student)).expect(200);

        expect(await rosterOf(nine._id)).toEqual([]);
        expect(await rosterOf(two._id)).toEqual([userId.student]);
    });

    test('a slot pick on one course does not disturb the roster of another course', async () => {
        const mine = await makeBatch({ title: 'Course A slot' });
        const elsewhere = await makeBatch({ course: otherCourseId, title: 'Course B slot', students: [userId.student] });
        await enroll(userId.student, courseId);

        await request(app).post(`/batch/join-batch/${mine._id}`).set(bearer(token.student)).expect(200);

        expect(await rosterOf(elsewhere._id)).toEqual([userId.student]);
    });

    test('joining the same batch twice is a no-op, not a duplicate roster entry', async () => {
        const batch = await makeBatch({ title: '9 AM' });
        await enroll(userId.student, courseId);

        await request(app).post(`/batch/join-batch/${batch._id}`).set(bearer(token.student)).expect(200);
        await request(app).post(`/batch/join-batch/${batch._id}`).set(bearer(token.student)).expect(200);

        expect(await rosterOf(batch._id)).toEqual([userId.student]);
    });

    test('a full batch is refused with 409 and its roster is untouched', async () => {
        const batch = await makeBatch({ title: 'Full', max: 1, students: [userId.other] });
        await enroll(userId.student, courseId);

        const res = await request(app)
            .post(`/batch/join-batch/${batch._id}`)
            .set(bearer(token.student));

        expect(res.status).toBe(409);
        expect(await rosterOf(batch._id)).toEqual([userId.other]);
    });

    test('concurrent joins on the last seat admit exactly one student', async () => {
        const batch = await makeBatch({ title: 'Last seat', max: 1 });
        await enroll(userId.student, courseId);
        await enroll(userId.other, courseId);

        const results = await Promise.all([
            request(app).post(`/batch/join-batch/${batch._id}`).set(bearer(token.student)),
            request(app).post(`/batch/join-batch/${batch._id}`).set(bearer(token.other)),
        ]);

        expect(results.map(r => r.status).sort()).toEqual([200, 409]);
        expect(await rosterOf(batch._id)).toHaveLength(1);
    });

    test('a student with no enrollment on the course is refused', async () => {
        const batch = await makeBatch({ title: '9 AM' });

        const res = await request(app)
            .post(`/batch/join-batch/${batch._id}`)
            .set(bearer(token.student));

        expect(res.status).toBe(403);
        expect(await rosterOf(batch._id)).toEqual([]);
    });

    test('an unpaid enrollment is refused', async () => {
        const batch = await makeBatch({ title: '9 AM' });
        await enroll(userId.student, courseId, { payment_status: 'unpaid' });

        const res = await request(app)
            .post(`/batch/join-batch/${batch._id}`)
            .set(bearer(token.student));

        expect(res.status).toBe(403);
        expect(await rosterOf(batch._id)).toEqual([]);
    });

    test('an expired enrollment is refused', async () => {
        const batch = await makeBatch({ title: '9 AM' });
        await enroll(userId.student, courseId, { expire_date: new Date(Date.now() - 3 * 86400000) });

        const res = await request(app)
            .post(`/batch/join-batch/${batch._id}`)
            .set(bearer(token.student));

        expect(res.status).toBe(403);
        expect(await rosterOf(batch._id)).toEqual([]);
    });

    test('an anonymous caller is refused', async () => {
        const batch = await makeBatch({ title: '9 AM' });
        await enroll(userId.student, courseId);

        const res = await request(app).post(`/batch/join-batch/${batch._id}`);

        expect(res.status).toBe(401);
        expect(await rosterOf(batch._id)).toEqual([]);
    });

    test('a malformed batch id is rejected without a cast error', async () => {
        await enroll(userId.student, courseId);

        const res = await request(app)
            .post('/batch/join-batch/not-an-object-id')
            .set(bearer(token.student));

        expect(res.status).toBe(400);
    });
});

describe('PUT /batch/update-batch/:id is staff-only', () => {
    test('a student cannot rewrite a roster through the admin route', async () => {
        const batch = await makeBatch({ title: '9 AM', students: [userId.other] });
        await enroll(userId.student, courseId);

        const res = await request(app)
            .put(`/batch/update-batch/${batch._id}`)
            .set(bearer(token.student))
            .send({ students: [userId.student] });

        expect(res.status).toBe(403);
        // The roster the student tried to overwrite is intact.
        expect(await rosterOf(batch._id)).toEqual([userId.other]);
    });

    test('an admin still can', async () => {
        const batch = await makeBatch({ title: '9 AM' });

        const res = await request(app)
            .put(`/batch/update-batch/${batch._id}`)
            .set(bearer(token.admin))
            .send({ students: [userId.student] });

        expect(res.status, res.text).toBe(200);
        expect(await rosterOf(batch._id)).toEqual([userId.student]);
    });
});
