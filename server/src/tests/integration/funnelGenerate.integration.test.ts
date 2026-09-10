import { describe, test, expect, beforeAll, afterAll, afterEach } from 'vitest';
import express, { type Express } from 'express';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';

/**
 * Funnel generation and the public read — ISOLATED integration test.
 *
 * Runs the real route chain in-process against an ephemeral in-memory MongoDB.
 * No real database, no network.
 *
 * The two properties worth guarding here are commercial, not cosmetic:
 *
 *   1. Generation REFUSES a course with no monthly price, rather than inventing
 *      one for a page that takes money.
 *   2. The public payload leaks no batch internals. The generated document has
 *      nowhere to put a roster or a Zoom URL, and this asserts that stays true.
 */

let mongo: MongoMemoryServer;
let app: Express;
let Profile: typeof import('@/models/Profile/profile.model').default;
let Course: typeof import('@/models/Courses/course.model').default;
let Batch: typeof import('@/models/Courses/batches.model').default;
let BatchSchedule: typeof import('@/models/Courses/batch_schedules').default;
let Funnel: typeof import('@/models/Funnel/funnel.model').default;
let AuthTokens: typeof import('@/utils/tokens').AuthTokens;

let adminToken = '';
let studentToken = '';
let adminId = '';

const uniq = () => Math.random().toString(36).slice(2, 10);

beforeAll(async () => {
    process.env.JSON_WEB_TOKEN_SECRET = process.env.JSON_WEB_TOKEN_SECRET || 'test-jwt-secret';

    mongo = await MongoMemoryServer.create();
    await mongoose.connect(mongo.getUri());

    const funnelRoutes = (await import('@/routes/funnel/funnel.routes')).default;
    Profile = (await import('@/models/Profile/profile.model')).default;
    Course = (await import('@/models/Courses/course.model')).default;
    Batch = (await import('@/models/Courses/batches.model')).default;
    BatchSchedule = (await import('@/models/Courses/batch_schedules')).default;
    Funnel = (await import('@/models/Funnel/funnel.model')).default;
    AuthTokens = (await import('@/utils/tokens')).AuthTokens;

    // Build the indexes before any test runs. Mongoose creates them in the
    // background, so without this the unique slug/share_token constraints the
    // tests rely on may not exist yet — which showed up as an intermittent
    // failure in the full suite but never when this file ran alone.
    await Funnel.init();

    app = express();
    app.use(cookieParser() as any);
    app.use(express.json());
    app.use('/api/funnel', funnelRoutes);

    const admin = await Profile.create({
        first_name: 'Admin', last_name: 'User', email: `admin-${uniq()}@example.com`,
        phone: `9${Math.floor(100000000 + Math.random() * 899999999)}`,
        role: 'admin', password: 'hashed-password-placeholder', verified: true,
    });
    adminId = String(admin._id);
    adminToken = new AuthTokens({ userId: adminId, email: admin.email }).generateAccessToken() as string;

    const student = await Profile.create({
        first_name: 'Student', last_name: 'User', email: `student-${uniq()}@example.com`,
        phone: `8${Math.floor(100000000 + Math.random() * 899999999)}`,
        role: 'student', password: 'hashed-password-placeholder', verified: true,
        pregnancy_stage: 'Trying to Conceive',
    });
    studentToken = new AuthTokens({ userId: String(student._id), email: student.email }).generateAccessToken() as string;
});

afterAll(async () => {
    await mongoose.disconnect();
    await mongo.stop();
});

afterEach(async () => {
    await Funnel.deleteMany({});
    await Course.deleteMany({});
    await Batch.deleteMany({});
    await BatchSchedule.deleteMany({});
});

const makeCourse = async (over: Record<string, unknown> = {}) =>
    Course.create({
        title: 'Pregnancy 101 Third Trimester',
        description: 'A course.',
        duration_hours: 20,
        created_by: adminId,
        is_published: true,
        price: [{ duration: 1, durationType: 'monthly', amount: 899 }],
        ...over,
    });

const generate = (body: Record<string, unknown>, token = adminToken) =>
    request(app).post('/api/funnel/generate-funnel').set('Authorization', `Bearer ${token}`).send(body);

describe('POST /api/funnel/generate-funnel', () => {
    test('one call turns a course into a working funnel', async () => {
        const course = await makeCourse();
        const res = await generate({ course_id: String(course._id) });

        expect(res.status).toBe(201);
        const funnel = res.body.data.funnel;
        expect(funnel.slug).toBe('pregnancy-101-third-trimester');
        expect(funnel.status).toBe('draft');
        expect(funnel.share_token).toEqual(expect.any(String));
        // Price resolved from the course's single 1-month tier, in paise.
        expect(funnel.offer.recurring_amount).toBe(89900);
        expect(funnel.offer.first_period_amount).toBe(9900);
        expect(funnel.offer.first_period_days).toBe(7);
        // Seeded content is present, so the page is renderable immediately.
        expect(funnel.content.quiz.questions).toHaveLength(6);
        expect(funnel.content.quiz.questions.at(-1).kind).toBe('contact');
        expect(funnel.content.concerns).toHaveLength(5);
        expect(funnel.content.faq).toHaveLength(4);
        expect(funnel.content.bands).toHaveLength(4);
    });

    test('REFUSES a course with no 1-month price instead of inventing one', async () => {
        const course = await makeCourse({ price: [{ duration: 12, durationType: 'monthly', amount: 9999 }] });
        const res = await generate({ course_id: String(course._id) });

        expect(res.status).toBe(409);
        expect(res.body.error?.[0]?.code).toBe('NO_MONTHLY_PRICE');
        expect(await Funnel.countDocuments({})).toBe(0);
    });

    test('REFUSES when two tiers both claim to be the monthly price', async () => {
        const course = await makeCourse({
            price: [
                { duration: 1, durationType: 'monthly', amount: 899 },
                { duration: 1, durationType: 'monthly', amount: 799 },
            ],
        });
        const res = await generate({ course_id: String(course._id) });
        expect(res.status).toBe(409);
        expect(res.body.error?.[0]?.code).toBe('AMBIGUOUS_MONTHLY_PRICE');
    });

    test('an explicit price override lets a priceless course still sell', async () => {
        const course = await makeCourse({ price: [] });
        const res = await generate({ course_id: String(course._id), recurring_amount: 1000 });

        expect(res.status).toBe(201);
        // Admin types rupees; the boundary converts to paise exactly once.
        expect(res.body.data.funnel.offer.recurring_amount).toBe(100000);
    });

    test('slug collisions resolve to a numbered variant rather than failing', async () => {
        const a = await makeCourse();
        const b = await makeCourse();

        const first = await generate({ course_id: String(a._id) });
        const second = await generate({ course_id: String(b._id) });

        expect(first.status).toBe(201);
        expect(second.status).toBe(201);
        expect(first.body.data.funnel.slug).toBe('pregnancy-101-third-trimester');
        expect(second.body.data.funnel.slug).toBe('pregnancy-101-third-trimester-2');
    });

    test('an explicitly requested slug that is taken reports a conflict', async () => {
        const a = await makeCourse();
        const b = await makeCourse();
        await generate({ course_id: String(a._id), slug: 'first-week' });

        const res = await generate({ course_id: String(b._id), slug: 'first-week' });
        expect(res.status).toBe(409);
        expect(res.body.error?.[0]?.code).toBe('SLUG_TAKEN');
    });

    test('derives batch options and week-one rows from real batch schedules', async () => {
        const course = await makeCourse();
        const batch = await Batch.create({
            course_id: course._id, title: 'Morning', max_students: 30,
            start_date: new Date(Date.now() + 86400000), end_date: new Date(Date.now() + 30 * 86400000),
        });
        const slots = await BatchSchedule.create([
            { batch_id: batch._id, day_of_week: 1, start_time: '06:30', end_time: '07:15' },
            { batch_id: batch._id, day_of_week: 3, start_time: '06:30', end_time: '07:15' },
            { batch_id: batch._id, day_of_week: 6, start_time: '17:00', end_time: '17:45' },
        ]);
        await Batch.findByIdAndUpdate(batch._id, { schedule: slots.map((s) => s._id) });

        const res = await generate({ course_id: String(course._id) });
        expect(res.status).toBe(201);
        const content = res.body.data.funnel.content;

        expect(content.batch_options_are_placeholder).toBe(false);
        expect(content.batch_options.map((o: any) => o.label)).toEqual(['6:30 AM', '5:00 PM']);
        expect(content.week_one.rows.map((r: any) => r.day_of_week)).toEqual([1, 3, 6]);
        // The 06:30 rows follow whatever slot the visitor picks; the 17:00 row is
        // pinned, which is how a fixed weekend session expresses itself as data.
        expect(content.week_one.rows[0].fixed_start_time).toBeNull();
        expect(content.week_one.rows[2].fixed_start_time).toBe('17:00');
        expect(content.week_one.rows[0].duration_minutes).toBe(45);
    });

    test('flags placeholder batch times when the course has no schedule', async () => {
        const course = await makeCourse();
        const res = await generate({ course_id: String(course._id) });

        expect(res.body.data.funnel.content.batch_options_are_placeholder).toBe(true);
        expect(res.body.data.warnings).toContain('batch_options_are_placeholder');
        // Seed testimonials must always warn, or invented reviews go live unseen.
        expect(res.body.data.warnings).toContain('testimonials_are_seed');
    });

    test('rejects a non-admin and an anonymous caller', async () => {
        const course = await makeCourse();
        expect((await generate({ course_id: String(course._id) }, studentToken)).status).toBe(403);
        expect((await request(app).post('/api/funnel/generate-funnel').send({ course_id: String(course._id) })).status).toBe(401);
    });

    test('404s an unknown course', async () => {
        const res = await generate({ course_id: new mongoose.Types.ObjectId().toString() });
        expect(res.status).toBe(404);
    });
});

describe('GET /api/funnel/course-options (the course picker)', () => {
    const options = (qs = '') =>
        request(app).get(`/api/funnel/course-options${qs}`).set('Authorization', `Bearer ${adminToken}`);

    test('lists courses with everything the picker needs to warn before choosing', async () => {
        await makeCourse({ title: 'Alpha Prenatal Course' });
        const res = await options();

        expect(res.status).toBe(200);
        const found = res.body.data.courses.find((c: any) => c.title === 'Alpha Prenatal Course');
        expect(found).toMatchObject({
            is_published: true,
            has_monthly_price: true,
            monthly_amount: 89900,
            funnel_count: 0,
        });
        // Projected: no curriculum trees or populated trainers in a dropdown feed.
        expect(found.description).toBeUndefined();
        expect(found.curriculums).toBeUndefined();
    });

    test('flags a course that cannot produce a funnel, and says why', async () => {
        // Generation refuses these, so the picker must warn BEFORE it is chosen.
        await makeCourse({ title: 'No Monthly Price Course', price: [{ duration: 12, durationType: 'monthly', amount: 9999 }] });
        const res = await options('?q=No Monthly Price');

        const found = res.body.data.courses[0];
        expect(found.has_monthly_price).toBe(false);
        expect(found.price_issue).toBe('NO_MONTHLY_PRICE');
        expect(found.monthly_amount).toBeNull();
    });

    test('searches by title, case-insensitively', async () => {
        await makeCourse({ title: 'Third Trimester Intensive' });
        await makeCourse({ title: 'Postnatal Recovery' });

        const hit = await options('?q=trimester');
        expect(hit.body.data.courses.map((c: any) => c.title)).toEqual(['Third Trimester Intensive']);

        const miss = await options('?q=zzz-no-such-course');
        expect(miss.body.data.courses).toEqual([]);
    });

    test('a regex metacharacter in the search box does not throw', async () => {
        // An unescaped "(" would be an invalid pattern and 500 the endpoint.
        await makeCourse({ title: 'Yoga (Gentle)' });
        const res = await options('?q=' + encodeURIComponent('Yoga (Gentle)'));
        expect(res.status).toBe(200);
        expect(res.body.data.courses.map((c: any) => c.title)).toEqual(['Yoga (Gentle)']);
    });

    test('reports how many funnels a course already has', async () => {
        const course = await makeCourse({ title: 'Already Has A Funnel' });
        await generate({ course_id: String(course._id) });

        const res = await options('?q=Already Has');
        expect(res.body.data.courses[0].funnel_count).toBe(1);
    });

    test('rejects a non-admin', async () => {
        expect((await request(app).get('/api/funnel/course-options')
            .set('Authorization', `Bearer ${studentToken}`)).status).toBe(403);
    });
});

describe('PUT /api/funnel/update-funnel/:id', () => {
    const update = (id: string, body: Record<string, unknown>, token = adminToken) =>
        request(app).put(`/api/funnel/update-funnel/${id}`).set('Authorization', `Bearer ${token}`).send(body);

    test('edits the name and the prices, converting rupees to paise once', async () => {
        const course = await makeCourse();
        const gen = await generate({ course_id: String(course._id) });
        const id = gen.body.data.funnel._id;

        const res = await update(id, { name: 'Winter campaign', first_period_amount: 149, recurring_amount: 1200 });

        expect(res.status).toBe(200);
        expect(res.body.data.funnel.name).toBe('Winter campaign');
        expect(res.body.data.funnel.offer.first_period_amount).toBe(14900);
        expect(res.body.data.funnel.offer.recurring_amount).toBe(120000);
    });

    test('renaming the link KEEPS the old one working', async () => {
        const course = await makeCourse();
        const gen = await generate({ course_id: String(course._id) });
        const { _id, slug: originalSlug } = gen.body.data.funnel;
        await request(app).post(`/api/funnel/publish-funnel/${_id}`).set('Authorization', `Bearer ${adminToken}`).send();

        const res = await update(_id, { slug: 'winter-offer' });
        expect(res.status).toBe(200);
        expect(res.body.data.funnel.slug).toBe('winter-offer');
        expect(res.body.data.funnel.previous_slugs).toContain(originalSlug);

        // The whole point: a link already sitting in a live ad must not 404.
        expect((await request(app).get(`/api/funnel/public-funnel/${originalSlug}`)).status).toBe(200);
        expect((await request(app).get('/api/funnel/public-funnel/winter-offer')).status).toBe(200);
    });

    test('refuses a link another funnel already owns', async () => {
        const a = await makeCourse();
        const b = await makeCourse();
        await generate({ course_id: String(a._id), slug: 'taken-link' });
        const second = await generate({ course_id: String(b._id), slug: 'other-link' });

        const res = await update(second.body.data.funnel._id, { slug: 'taken-link' });
        expect(res.status).toBe(409);
        expect(res.body.error?.[0]?.code).toBe('SLUG_TAKEN');
    });

    test('refuses a mandate ceiling below the monthly charge', async () => {
        // Unfulfillable: the first recurring debit would simply be declined.
        const course = await makeCourse();
        const gen = await generate({ course_id: String(course._id) });

        const res = await update(gen.body.data.funnel._id, { recurring_amount: 2000, mandate_max_amount: 500 });
        expect(res.status).toBe(400);
    });

    test('rejects a non-admin and 404s an unknown funnel', async () => {
        const course = await makeCourse();
        const gen = await generate({ course_id: String(course._id) });
        expect((await update(gen.body.data.funnel._id, { name: 'x' }, studentToken)).status).toBe(403);
        expect((await update(new mongoose.Types.ObjectId().toString(), { name: 'x' })).status).toBe(404);
    });
});

describe('DELETE /api/funnel/delete-funnel/:id', () => {
    const remove = (id: string, token = adminToken) =>
        request(app).delete(`/api/funnel/delete-funnel/${id}`).set('Authorization', `Bearer ${token}`);

    test('archives instead of removing, and takes the page offline', async () => {
        const course = await makeCourse();
        const gen = await generate({ course_id: String(course._id) });
        const { _id, slug } = gen.body.data.funnel;
        await request(app).post(`/api/funnel/publish-funnel/${_id}`).set('Authorization', `Bearer ${adminToken}`).send();
        expect((await request(app).get(`/api/funnel/public-funnel/${slug}`)).status).toBe(200);

        const res = await remove(_id);
        expect(res.status).toBe(200);
        expect(res.body.data.wasPublished).toBe(true);

        // Offline...
        expect((await request(app).get(`/api/funnel/public-funnel/${slug}`)).status).toBe(404);
        // ...but the record and its slug survive, so no later funnel can claim
        // the slug and hijack an old ad's traffic.
        const stillThere = await Funnel.findById(_id);
        expect(stillThere).toBeTruthy();
        expect(stillThere!.status).toBe('archived');
    });

    test('archived funnels drop out of the default list but are reachable by filter', async () => {
        const course = await makeCourse();
        const gen = await generate({ course_id: String(course._id) });
        await remove(gen.body.data.funnel._id);

        const listed = await request(app).get('/api/funnel/all-funnels').set('Authorization', `Bearer ${adminToken}`);
        expect(listed.body.data.funnels).toHaveLength(0);

        // Archiving must not be a black hole.
        const archived = await request(app).get('/api/funnel/all-funnels?status=archived').set('Authorization', `Bearer ${adminToken}`);
        expect(archived.body.data.funnels).toHaveLength(1);
    });

    test('an archived funnel can be restored', async () => {
        const course = await makeCourse();
        const gen = await generate({ course_id: String(course._id) });
        const id = gen.body.data.funnel._id;
        await remove(id);

        const restored = await request(app).post(`/api/funnel/unpublish-funnel/${id}`).set('Authorization', `Bearer ${adminToken}`).send();
        expect(restored.status).toBe(200);
        expect(restored.body.data.funnel.status).toBe('draft');
    });

    test('rejects a non-admin', async () => {
        const course = await makeCourse();
        const gen = await generate({ course_id: String(course._id) });
        expect((await remove(gen.body.data.funnel._id, studentToken)).status).toBe(403);
    });
});

describe('GET /api/funnel/all-funnels search', () => {
    test('filters by name or slug', async () => {
        const a = await makeCourse({ title: 'Searchable Alpha' });
        const b = await makeCourse({ title: 'Unrelated Beta' });
        await generate({ course_id: String(a._id) });
        await generate({ course_id: String(b._id) });

        const res = await request(app).get('/api/funnel/all-funnels?q=alpha').set('Authorization', `Bearer ${adminToken}`);
        expect(res.body.data.funnels).toHaveLength(1);
        expect(res.body.data.funnels[0].name).toBe('Searchable Alpha');
    });
});

describe('GET /api/funnel/public-funnel/:key', () => {
    const publish = async (id: string) =>
        request(app).post(`/api/funnel/publish-funnel/${id}`).set('Authorization', `Bearer ${adminToken}`).send();

    test('a draft is not publicly readable; a published funnel is', async () => {
        const course = await makeCourse();
        const gen = await generate({ course_id: String(course._id) });
        const { _id, slug } = gen.body.data.funnel;

        expect((await request(app).get(`/api/funnel/public-funnel/${slug}`)).status).toBe(404);

        const pub = await publish(_id);
        expect(pub.status).toBe(200);
        expect(pub.body.data.funnel.published_at).toBeTruthy();

        const res = await request(app).get(`/api/funnel/public-funnel/${slug}`);
        expect(res.status).toBe(200);
        expect(res.body.data.slug).toBe(slug);
        expect(res.body.data.viewer.is_authenticated).toBe(false);
    });

    test('withholds billing mechanics and internal metadata', async () => {
        const course = await makeCourse();
        const gen = await generate({ course_id: String(course._id) });
        await publish(gen.body.data.funnel._id);

        const res = await request(app).get(`/api/funnel/public-funnel/${gen.body.data.funnel.slug}`);
        const body = res.body.data;

        // The client sends no amounts and no plan ids, so these would only invite
        // tampering attempts.
        expect(body.offer.plan_code).toBeUndefined();
        expect(body.offer.razorpay_plan_id).toBeUndefined();
        expect(body.offer.grace_days).toBeUndefined();
        expect(body.offer.total_count).toBeUndefined();
        // Operational metadata is nobody's business on a marketing page.
        expect(body.view_count).toBeUndefined();
        expect(body.created_by).toBeUndefined();
        expect(body.source_fingerprint).toBeUndefined();
        expect(body.share_token).toBeUndefined();
        // Prices the page must show are present.
        expect(body.offer.recurring_amount).toBe(89900);
        expect(body.offer.first_period_amount).toBe(9900);
    });

    test('never exposes batch rosters or Zoom credentials', async () => {
        const course = await makeCourse();
        const batch = await Batch.create({
            course_id: course._id, title: 'Morning', max_students: 30,
            start_date: new Date(Date.now() + 86400000), end_date: new Date(Date.now() + 30 * 86400000),
            students: [adminId],
            zoom_meeting_id: '999888777',
            zoom_meeting_password: 'super-secret',
            zoom_join_url: 'https://us02web.zoom.us/j/999888777',
            zoom_start_url: 'https://us02web.zoom.us/s/999888777?zak=LEAKED',
        });
        const slot = await BatchSchedule.create({
            batch_id: batch._id, day_of_week: 1, start_time: '06:30', end_time: '07:15',
            emailforTheMeeting: 'host@internal.example.com',
            webinar_link: 'https://internal.example.com/webinar',
        });
        await Batch.findByIdAndUpdate(batch._id, { schedule: [slot._id] });

        const gen = await generate({ course_id: String(course._id) });
        await publish(gen.body.data.funnel._id);
        const res = await request(app).get(`/api/funnel/public-funnel/${gen.body.data.funnel.slug}`);

        // Assert against the whole serialised payload: a targeted field check
        // would miss a leak that arrives nested somewhere new.
        const raw = JSON.stringify(res.body);
        for (const secret of [
            'super-secret', 'zak=LEAKED', 'host@internal.example.com',
            'https://internal.example.com/webinar', '999888777', adminId,
        ]) {
            expect(raw).not.toContain(secret);
        }
    });

    test('resolves a renamed funnel through previous_slugs and the share token', async () => {
        const course = await makeCourse();
        const gen = await generate({ course_id: String(course._id) });
        const { _id, slug, share_token } = gen.body.data.funnel;
        await publish(_id);

        // Simulate a rename: a live ad's URL must keep working.
        await Funnel.findByIdAndUpdate(_id, { slug: 'renamed-offer', $push: { previous_slugs: slug } });

        expect((await request(app).get(`/api/funnel/public-funnel/renamed-offer`)).status).toBe(200);
        expect((await request(app).get(`/api/funnel/public-funnel/${slug}`)).status).toBe(200);
        expect((await request(app).get(`/api/funnel/public-funnel/${share_token}`)).status).toBe(200);
    });

    test('greets a logged-in viewer by name and reports enrollment state', async () => {
        const course = await makeCourse();
        const gen = await generate({ course_id: String(course._id) });
        await publish(gen.body.data.funnel._id);

        const res = await request(app)
            .get(`/api/funnel/public-funnel/${gen.body.data.funnel.slug}`)
            .set('Authorization', `Bearer ${studentToken}`);

        expect(res.body.data.viewer).toMatchObject({
            is_authenticated: true, first_name: 'Student', already_enrolled: false,
        });
    });

    test('404s an unknown key', async () => {
        expect((await request(app).get('/api/funnel/public-funnel/nope-not-here')).status).toBe(404);
    });
});

describe('POST /api/funnel/track-event/:key', () => {
    test('increments the whitelisted counter for a published funnel', async () => {
        const course = await makeCourse();
        const gen = await generate({ course_id: String(course._id) });
        const { _id, slug } = gen.body.data.funnel;
        await request(app).post(`/api/funnel/publish-funnel/${_id}`).set('Authorization', `Bearer ${adminToken}`).send();

        await request(app).post(`/api/funnel/track-event/${slug}`).send({ event: 'view' }).expect(204);
        await request(app).post(`/api/funnel/track-event/${slug}`).send({ event: 'view' }).expect(204);
        await request(app).post(`/api/funnel/track-event/${slug}`).send({ event: 'checkout' }).expect(204);

        const after = await Funnel.findById(_id);
        expect(after?.view_count).toBe(2);
        expect(after?.checkout_count).toBe(1);
        expect(after?.start_count).toBe(0);
    });

    test('ignores an unknown event name and an unknown slug without leaking either', async () => {
        // Always 204: the response must not reveal whether a slug exists.
        await request(app).post('/api/funnel/track-event/whatever').send({ event: 'delete_everything' }).expect(204);
        await request(app).post('/api/funnel/track-event/no-such-funnel').send({ event: 'view' }).expect(204);
    });
});

describe('POST /api/funnel/resync-funnel/:id', () => {
    /** A course with `count` batches, each running one slot on Monday. */
    const withBatches = async (courseId: string, times: string[]) => {
        for (const t of times) {
            const batch = await Batch.create({
                course_id: courseId, title: `Batch ${t}`, max_students: 30,
                start_date: new Date(Date.now() + 86400000), end_date: new Date(Date.now() + 30 * 86400000),
            });
            // A one-hour window: the schema caps a session at 600 minutes.
            const end = `${String((Number(t.slice(0, 2)) + 1) % 24).padStart(2, '0')}:${t.slice(3)}`;
            const slot = await BatchSchedule.create({
                batch_id: batch._id, day_of_week: 1, start_time: t, end_time: end,
            });
            await Batch.findByIdAndUpdate(batch._id, { schedule: [slot._id] });
        }
    };

    const resync = (id: string, token = adminToken) =>
        request(app).post(`/api/funnel/resync-funnel/${id}`).set('Authorization', `Bearer ${token}`);

    test('picks up batches added after the funnel was generated, keeping the same link', async () => {
        const course = await makeCourse();
        await withBatches(String(course._id), ['06:30']);

        const generated = await generate({ course_id: String(course._id) });
        const funnel = generated.body.data.funnel;
        expect(funnel.content.batch_options).toHaveLength(1);

        // Marketing adds evening batches after the ad is already running.
        await withBatches(String(course._id), ['17:30', '19:30']);

        const res = await resync(funnel._id);
        expect(res.status).toBe(200);
        expect(res.body.data.batch_options_before).toBe(1);
        expect(res.body.data.batch_options_after).toBe(3);
        expect(res.body.data.funnel.content.batch_options.map((o: any) => o.label))
            .toEqual(['6:30 AM', '5:30 PM', '7:30 PM']);
        // The link an ad already points at must survive a refresh.
        expect(res.body.data.funnel.slug).toBe(funnel.slug);
        expect(res.body.data.funnel.share_token).toBe(funnel.share_token);
    });

    test('never changes the price, even when the course price has moved', async () => {
        const course = await makeCourse();
        const generated = await generate({ course_id: String(course._id) });
        const funnel = generated.body.data.funnel;
        expect(funnel.offer.recurring_amount).toBe(89900);

        await Course.findByIdAndUpdate(course._id, {
            price: [{ duration: 1, durationType: 'monthly', amount: 1499 }],
        });

        const res = await resync(funnel._id);
        expect(res.status).toBe(200);
        // A course price edit must not silently reprice a live page.
        expect(res.body.data.funnel.offer.recurring_amount).toBe(89900);
    });

    test('keeps a published funnel live and preserves its counters', async () => {
        const course = await makeCourse();
        const generated = await generate({ course_id: String(course._id) });
        const funnel = generated.body.data.funnel;

        await request(app).post(`/api/funnel/publish-funnel/${funnel._id}`)
            .set('Authorization', `Bearer ${adminToken}`).expect(200);
        await request(app).post(`/api/funnel/track-event/${funnel.slug}`).send({ event: 'view' }).expect(204);

        const res = await resync(funnel._id);
        expect(res.status).toBe(200);
        expect(res.body.data.funnel.status).toBe('published');
        expect(res.body.data.funnel.view_count).toBe(1);
    });

    test('does not wipe an authored trainer bio or photo', async () => {
        const course = await makeCourse({ trainers: [adminId] });
        const generated = await generate({ course_id: String(course._id) });
        const funnel = generated.body.data.funnel;

        await Funnel.findByIdAndUpdate(funnel._id, {
            'trainer.bio': 'Twelve years with expecting mothers.',
            'trainer.photo_url': 'https://cdn.example.com/rita.jpg',
        });

        const res = await resync(funnel._id);
        expect(res.status).toBe(200);
        expect(res.body.data.funnel.trainer.bio).toBe('Twelve years with expecting mothers.');
        expect(res.body.data.funnel.trainer.photo_url).toBe('https://cdn.example.com/rita.jpg');
    });

    test('is admin-only and 404s an unknown funnel', async () => {
        const course = await makeCourse();
        const generated = await generate({ course_id: String(course._id) });

        await resync(generated.body.data.funnel._id, studentToken).expect(403);
        await resync(new mongoose.Types.ObjectId().toString()).expect(404);
    });
});

describe('DELETE /api/funnel/purge-funnel/:id', () => {
    let FunnelLead: typeof import('@/models/Funnel/funnelLead.model').default;
    let RazorpaySubscription: typeof import('@/models/Payments/subscription.model').default;

    beforeAll(async () => {
        FunnelLead = (await import('@/models/Funnel/funnelLead.model')).default;
        RazorpaySubscription = (await import('@/models/Payments/subscription.model')).default;
    });

    afterEach(async () => {
        await FunnelLead.deleteMany({});
        await RazorpaySubscription.deleteMany({});
    });

    const purge = (id: string, token = adminToken) =>
        request(app).delete(`/api/funnel/purge-funnel/${id}`).set('Authorization', `Bearer ${token}`);
    const check = (id: string, token = adminToken) =>
        request(app).get(`/api/funnel/delete-check/${id}`).set('Authorization', `Bearer ${token}`);

    const draftFunnel = async () => {
        const course = await makeCourse();
        const res = await generate({ course_id: String(course._id) });
        return res.body.data.funnel;
    };

    test('removes a never-published funnel with no leads and no mandates', async () => {
        const funnel = await draftFunnel();

        const pre = await check(funnel._id);
        expect(pre.body.data.can_hard_delete).toBe(true);
        expect(pre.body.data.blockers).toEqual([]);

        await purge(funnel._id).expect(200);
        expect(await Funnel.findById(funnel._id)).toBeNull();
    });

    /**
     * The slug is the whole reason archiving exists: freeing it lets the next
     * funnel for a similarly-titled course claim the same URL and serve an old
     * ad's traffic a different offer.
     */
    test('refuses a funnel that has been published, even after it is unpublished', async () => {
        const funnel = await draftFunnel();
        await request(app).post(`/api/funnel/publish-funnel/${funnel._id}`)
            .set('Authorization', `Bearer ${adminToken}`).expect(200);
        await request(app).post(`/api/funnel/unpublish-funnel/${funnel._id}`)
            .set('Authorization', `Bearer ${adminToken}`).expect(200);

        // 400, not 409: publishing no longer blocks outright, it demands a
        // typed confirmation (see the force-delete describe below).
        const res = await purge(funnel._id);
        expect(res.status).toBe(400);
        expect(res.body.error?.[0]?.blockers).toContain('was_published');
        expect(res.body.error?.[0]?.can_force_delete).toBe(true);
        // Still there, so the slug stays reserved.
        expect(await Funnel.findById(funnel._id)).not.toBeNull();
    });

    test('refuses a funnel somebody registered through', async () => {
        const funnel = await draftFunnel();
        await FunnelLead.create({ profile_id: new mongoose.Types.ObjectId(), funnel_id: funnel._id, funnel_slug: funnel.slug, answers: [] });

        const res = await purge(funnel._id);
        expect(res.status).toBe(400);
        expect(res.body.error?.[0]?.blockers).toContain('has_leads');
        expect(res.body.error?.[0]?.lead_count).toBe(1);
    });

    /** A rename does not rewrite leads already recorded under the old slug. */
    test('counts leads recorded under a previous slug', async () => {
        const funnel = await draftFunnel();
        await FunnelLead.create({ profile_id: new mongoose.Types.ObjectId(), funnel_slug: funnel.slug, answers: [] });
        await request(app).put(`/api/funnel/update-funnel/${funnel._id}`)
            .set('Authorization', `Bearer ${adminToken}`).send({ slug: 'renamed-funnel' }).expect(200);

        const res = await check(funnel._id);
        expect(res.body.data.lead_count).toBe(1);
        expect(res.body.data.can_hard_delete).toBe(false);
        await purge(funnel._id).expect(400);
    });

    test('refuses a funnel a mandate references', async () => {
        const funnel = await draftFunnel();
        await RazorpaySubscription.create({
            student_id: new mongoose.Types.ObjectId(),
            user_id: 'u1',
            course_id: new mongoose.Types.ObjectId(),
            funnel_id: funnel._id,
            razorpay_subscription_id: `sub_${uniq()}`,
            razorpay_plan_id: 'plan_test',
            upfront_amount_paise: 9900,
            recurring_amount_paise: 89900,
            mandate_max_paise: 150000,
            total_count: 120,
            state: 'active',
            start_at: new Date(),
            expire_by: new Date(Date.now() + 86400000),
        });

        const res = await purge(funnel._id);
        expect(res.status).toBe(409);
        expect(res.body.error?.[0]?.blockers).toContain('has_subscriptions');
    });

    test('is admin-only and 404s an unknown funnel', async () => {
        const funnel = await draftFunnel();
        await purge(funnel._id, studentToken).expect(403);
        await check(funnel._id, studentToken).expect(403);
        await purge(new mongoose.Types.ObjectId().toString()).expect(404);
    });
});

describe('force delete (published / has leads)', () => {
    let FunnelLead: typeof import('@/models/Funnel/funnelLead.model').default;
    let RazorpaySubscription: typeof import('@/models/Payments/subscription.model').default;

    beforeAll(async () => {
        FunnelLead = (await import('@/models/Funnel/funnelLead.model')).default;
        RazorpaySubscription = (await import('@/models/Payments/subscription.model')).default;
    });

    afterEach(async () => {
        await FunnelLead.deleteMany({});
        await RazorpaySubscription.deleteMany({});
    });

    const purge = (id: string, confirmSlug?: string) =>
        request(app).delete(`/api/funnel/purge-funnel/${id}`)
            .set('Authorization', `Bearer ${adminToken}`)
            .send(confirmSlug ? { confirm_slug: confirmSlug } : {});

    const publishedFunnel = async () => {
        const course = await makeCourse();
        const gen = await generate({ course_id: String(course._id) });
        const funnel = gen.body.data.funnel;
        await request(app).post(`/api/funnel/publish-funnel/${funnel._id}`)
            .set('Authorization', `Bearer ${adminToken}`).expect(200);
        return funnel;
    };

    test('refuses without the typed slug, and says which slug to type', async () => {
        const funnel = await publishedFunnel();
        const res = await purge(funnel._id);
        expect(res.status).toBe(400);
        expect(res.body.message).toContain(funnel.slug);
        expect(await Funnel.findById(funnel._id)).not.toBeNull();
    });

    test('refuses a near-miss slug — a wrong slug is a wrong funnel', async () => {
        const funnel = await publishedFunnel();
        await purge(funnel._id, `${funnel.slug}x`).expect(400);
        await purge(funnel._id, funnel.slug.toUpperCase()).expect(400);
    });

    /**
     * The row survives as a tombstone ONLY to hold its slug: freeing it would
     * let the next funnel for a similarly-named course inherit a live ad's URL.
     */
    test('with the typed slug it disappears from every view but keeps the slug reserved', async () => {
        const funnel = await publishedFunnel();
        await FunnelLead.create({ profile_id: new mongoose.Types.ObjectId(), funnel_id: funnel._id, funnel_slug: funnel.slug, answers: [] });

        const res = await purge(funnel._id, funnel.slug);
        expect(res.status).toBe(200);
        expect(res.body.data.tombstoned).toBe(true);

        // Gone from the default list, the archived filter, and by name.
        for (const qs of ['', '?status=archived', '?status=draft', '?status=published', '?status=deleted', `?q=${funnel.slug}`]) {
            const list = await request(app).get(`/api/funnel/all-funnels${qs}`)
                .set('Authorization', `Bearer ${adminToken}`).expect(200);
            expect(list.body.data.funnels.map((f: any) => f._id)).not.toContain(funnel._id);
        }

        // Public link is dead.
        await request(app).get(`/api/funnel/public-funnel/${funnel.slug}`).expect(404);

        // But the slug is still taken: a new funnel gets -2, never the same URL.
        const other = await makeCourse();
        const again = await generate({ course_id: String(other._id) });
        expect(again.body.data.funnel.slug).not.toBe(funnel.slug);
    });

    test('a tombstone cannot be resurrected, edited or re-read', async () => {
        const funnel = await publishedFunnel();
        await purge(funnel._id, funnel.slug).expect(200);

        const auth = { Authorization: `Bearer ${adminToken}` };
        await request(app).post(`/api/funnel/publish-funnel/${funnel._id}`).set(auth).expect(404);
        await request(app).post(`/api/funnel/unpublish-funnel/${funnel._id}`).set(auth).expect(404);
        await request(app).put(`/api/funnel/update-funnel/${funnel._id}`).set(auth).send({ name: 'back' }).expect(404);
        await request(app).post(`/api/funnel/resync-funnel/${funnel._id}`).set(auth).expect(404);
        await request(app).delete(`/api/funnel/delete-funnel/${funnel._id}`).set(auth).expect(404);
    });

    test('a mandate blocks deletion outright — no typed slug can override money', async () => {
        const funnel = await publishedFunnel();
        await RazorpaySubscription.create({
            student_id: new mongoose.Types.ObjectId(), user_id: 'u1',
            course_id: new mongoose.Types.ObjectId(), funnel_id: funnel._id,
            razorpay_subscription_id: `sub_${uniq()}`, razorpay_plan_id: 'plan_test',
            upfront_amount_paise: 9900, recurring_amount_paise: 89900, mandate_max_paise: 150000,
            total_count: 120, state: 'active', start_at: new Date(),
            expire_by: new Date(Date.now() + 86400000),
        });

        const res = await purge(funnel._id, funnel.slug);
        expect(res.status).toBe(409);
        expect(res.body.error?.[0]?.can_force_delete).toBe(false);
        expect(await Funnel.findById(funnel._id)).not.toBeNull();
    });
});
