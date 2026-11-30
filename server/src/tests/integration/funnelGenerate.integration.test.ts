import { describe, test, expect, beforeAll, afterAll, afterEach, vi } from 'vitest';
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

// Set BEFORE any import of configurations.ts, which snapshots process.env at
// import time. Enables the expiring-link path and the demo template so the
// demo tests exercise the real code rather than its "not configured" guard.
process.env.MSG91_WA_DEMO_TEMPLATE = 'p101_demo_class';
process.env.LINK_EXPIRY_ENABLED = 'true';
process.env.LINK_BASE_URL = 'https://app.pregnancy101.in';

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
let studentId = '';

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
    studentId = String(student._id);
    studentToken = new AuthTokens({ userId: studentId, email: student.email }).generateAccessToken() as string;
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

    /**
     * The printed guide ships with the first MONTHLY charge, not the
     * {{first_amount}} week — matching the design exactly. Getting this wrong
     * either promises a physical product the week does not deliver, or (the
     * previous copy) implies it is free regardless of whether the customer
     * ever continues past day 8.
     */
    test('the offer never promises the printed guide as part of the first-week price', async () => {
        const course = await makeCourse();
        const res = await generate({ course_id: String(course._id) });
        const offer = res.body.data.funnel.offer;

        expect(offer.includes).toEqual([
            'Five sessions, Monday to Friday, in your batch time',
            "Saturday Q&A with Rita ma'am",
        ]);
        expect(offer.order_rows).toHaveLength(3);
        expect(offer.order_rows.map((r: any) => r.label)).toEqual([
            'P101 first week, guided',
            // {{period}} is "week" or "month" from the offer's billing interval.
            'Then {{recurring_amount}} a {{period}}',
            'Due today',
        ]);
        expect(offer.order_rows[1].sub).toContain('includes the printed guide');

        const refundFaq = res.body.data.funnel.content.faq.find((f: any) => f.id === 'f_refund');
        expect(refundFaq.answer).toContain('included only with the {{recurring_amount}} {{period_adj}} plan');

        const liveFaq = res.body.data.funnel.content.faq.find((f: any) => f.id === 'f_live');
        expect(liveFaq.answer).toBe("The joining link stays active for 3 days after each session, so you can watch it whenever you're free.");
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

    /**
     * Rita is the face of every P101 course, not a property of any one of
     * them, so a course with no trainer assigned (the common case) must not
     * lose her photo, bio and intro video — only a REAL, distinct trainer
     * should ever replace them.
     */
    test('falls back to the seeded Rita trainer (photo, bio, video) when no trainer is assigned', async () => {
        const course = await makeCourse();
        const res = await generate({ course_id: String(course._id) });

        const trainer = res.body.data.funnel.trainer;
        expect(trainer.name).toBe('Rita Singha');
        expect(trainer.bio).toContain('Prenatal yoga educator');
        expect(trainer.video_embed_id).toBe('G23bsrNRxR4');
        expect(trainer.video_caption).toBe("40 seconds from Rita ma'am");
    });

    test('a real assigned trainer replaces the name, and never inherits Rita\'s video', async () => {
        const course = await makeCourse({ trainers: [adminId] });
        const res = await generate({ course_id: String(course._id) });

        const trainer = res.body.data.funnel.trainer;
        expect(trainer.name).toBe('Admin User');
        // No intro_video_url on this course, so no video at all — showing
        // Rita's video under someone else's name would misattribute it.
        expect(trainer.video_embed_id).toBe('');
        expect(trainer.video_caption).toBe('');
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

    /**
     * The first-week routine an admin writes by hand has no source to re-derive
     * from. Resync re-reads everything else off the course, so without an
     * explicit guard the next refresh would replace curated copy with whatever
     * the batch schedule's class titles happen to be — which is the whole
     * reason the manual routine exists.
     */
    test('a hand-written first-week routine survives a resync', async () => {
        const course = await makeCourse();
        await withBatches(String(course._id), ['06:30']);
        const generated = await generate({ course_id: String(course._id) });
        const funnel = generated.body.data.funnel;

        const saved = await request(app)
            .put(`/api/funnel/update-funnel/${funnel._id}`)
            .set('Authorization', `Bearer ${adminToken}`)
            .send({
                week_one_rows: [
                    { day_of_week: 1, session_title: 'Gentle stretches', duration_minutes: 45, mode: 'live' },
                    { day_of_week: 3, session_title: 'Breathing practice', duration_minutes: 30, mode: 'live' },
                    // Blank titles are how the editor says "no session that day".
                    { day_of_week: 5, session_title: '   ', mode: 'live' },
                ],
            });
        expect(saved.status).toBe(200);
        expect(saved.body.data.funnel.content.week_one.rows).toHaveLength(2);
        expect(saved.body.data.funnel.content.week_one.rows_source).toBe('manual');

        // The course changes underneath it, which is what resync exists for.
        await withBatches(String(course._id), ['17:30']);
        const res = await resync(funnel._id);
        expect(res.status).toBe(200);

        const after = await Funnel.findById(funnel._id).lean() as any;
        expect(after.content.week_one.rows.map((r: any) => r.session_title))
            .toEqual(['Gentle stretches', 'Breathing practice']);
        // ...while everything that IS derived still refreshed.
        expect(after.content.batch_options.length).toBeGreaterThan(1);
    });

    test('a fixed start time is kept, and a malformed one is refused by day', async () => {
        const course = await makeCourse();
        await withBatches(String(course._id), ['06:30']);
        const generated = await generate({ course_id: String(course._id) });
        const funnel = generated.body.data.funnel;

        const put = (body: Record<string, unknown>) => request(app)
            .put(`/api/funnel/update-funnel/${funnel._id}`)
            .set('Authorization', `Bearer ${adminToken}`).send(body);

        const ok = await put({
            week_one_rows: [
                // Empty time = follows whichever batch slot the visitor picked.
                { day_of_week: 1, session_title: 'Gentle stretches', mode: 'live' },
                // A pinned slot, the same for everyone (the weekend Q&A case).
                { day_of_week: 6, session_title: 'Live Q&A', fixed_start_time: '17:00', duration_minutes: 45, mode: 'live' },
            ],
        });
        expect(ok.status).toBe(200);
        const rows = ok.body.data.funnel.content.week_one.rows;
        expect(rows[0].fixed_start_time).toBeNull();
        expect(rows[1].fixed_start_time).toBe('17:00');

        const bad = await put({
            week_one_rows: [{ day_of_week: 1, session_title: 'Gentle stretches', fixed_start_time: '25:99', mode: 'live' }],
        });
        expect(bad.status).toBe(400);
        // Named by session, so the admin knows WHICH of seven rows to fix.
        expect(bad.body.message).toContain('Gentle stretches');

        // ...and the refusal changed nothing.
        const after = await Funnel.findById(funnel._id).lean() as any;
        expect(after.content.week_one.rows).toHaveLength(2);
    });

    test('releasing the routine lets the course drive it again', async () => {
        const course = await makeCourse();
        await withBatches(String(course._id), ['06:30']);
        const generated = await generate({ course_id: String(course._id) });
        const funnel = generated.body.data.funnel;
        const derived = generated.body.data.funnel.content.week_one.rows.length;

        const put = (body: Record<string, unknown>) => request(app)
            .put(`/api/funnel/update-funnel/${funnel._id}`)
            .set('Authorization', `Bearer ${adminToken}`).send(body);

        await put({ week_one_rows: [{ day_of_week: 2, session_title: 'Mine', mode: 'live' }] });
        await put({ week_one_rows: null });

        const released = await Funnel.findById(funnel._id).lean() as any;
        expect(released.content.week_one.rows_source).toBe('derived');
        // Not blanked on release — it stays visible until the next refresh.
        expect(released.content.week_one.rows).toHaveLength(1);

        await resync(funnel._id);
        const after = await Funnel.findById(funnel._id).lean() as any;
        expect(after.content.week_one.rows).toHaveLength(derived);
        expect(after.content.week_one.rows.map((r: any) => r.session_title)).not.toContain('Mine');
    });

    test('an unrelated edit never silently pins the routine as manual', async () => {
        const course = await makeCourse();
        await withBatches(String(course._id), ['06:30']);
        const generated = await generate({ course_id: String(course._id) });
        const funnel = generated.body.data.funnel;

        await request(app)
            .put(`/api/funnel/update-funnel/${funnel._id}`)
            .set('Authorization', `Bearer ${adminToken}`)
            .send({ name: 'Renamed' });

        const after = await Funnel.findById(funnel._id).lean() as any;
        expect(after.content.week_one.rows_source).toBe('derived');
    });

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

    /**
     * The reason resync exists at all now: a funnel is a snapshot, so a copy
     * correction shipped after it was generated is invisible on it forever.
     * Regenerating would fix the copy but mint a new slug and break live ads.
     */
    test('pulls corrected seed COPY onto an existing funnel', async () => {
        const course = await makeCourse();
        const generated = await generate({ course_id: String(course._id) });
        const funnel = generated.body.data.funnel;

        // Simulate a funnel generated before several copy fixes shipped.
        await Funnel.updateOne({ _id: funnel._id }, {
            $set: {
                'offer.footnote': 'UPI Autopay via Razorpay. Mandate limit {{mandate_max}}. Old wording.',
                'offer.includes': ['Six live sessions in your batch time', 'Stale item'],
                'content.book_caption': 'Yours to keep whether you continue or not.',
            },
        });

        await resync(funnel._id).expect(200);

        const after = await Funnel.findById(funnel._id);
        expect(after!.offer.footnote).toBe(
            'UPI Autopay via Razorpay. The {{first_amount}} buys the week outright and is not refunded.');
        expect(after!.offer.footnote).not.toContain('Mandate limit');
        expect(after!.offer.includes).toEqual([
            'Five sessions, Monday to Friday, in your batch time',
            "Saturday Q&A with Rita ma'am",
        ]);
        expect(after!.content.book_caption).toContain('not the {{first_amount}} first week');
        // Copy added after the funnel existed lands too.
        expect(after!.content.thanks.done_greeting).toBe('Hello {{name}},');
    });

    /**
     * The allowlist exists for exactly this: built.payload.offer carries the
     * AMOUNTS as well as the copy, and copying those would silently reprice a
     * live funnel from the course on every refresh.
     */
    test('refreshing copy never touches the price', async () => {
        const course = await makeCourse();
        const generated = await generate({ course_id: String(course._id), recurring_amount: 1234 });
        const funnel = generated.body.data.funnel;
        expect(funnel.offer.recurring_amount).toBe(123400);

        // The course price moves underneath it.
        await Course.findByIdAndUpdate(course._id, {
            price: [{ duration: 1, durationType: 'monthly', amount: 4999 }],
        });

        await resync(funnel._id).expect(200);

        const after = await Funnel.findById(funnel._id);
        expect(after!.offer.recurring_amount).toBe(123400);
        expect(after!.offer.first_period_amount).toBe(9900);
        expect(after!.offer.mandate_max_amount).toBe(funnel.offer.mandate_max_amount);
    });

    test('does not reset hand-replaced testimonials to the seeded examples', async () => {
        const course = await makeCourse();
        const generated = await generate({ course_id: String(course._id) });
        const funnel = generated.body.data.funnel;

        await Funnel.updateOne({ _id: funnel._id }, {
            $set: { 'content.testimonials': [{ id: 'real1', quote: 'A real review.', name: 'Priya', is_seed: false }] },
        });

        await resync(funnel._id).expect(200);

        const after = await Funnel.findById(funnel._id);
        expect(after!.content.testimonials).toHaveLength(1);
        expect(after!.content.testimonials[0].quote).toBe('A real review.');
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

    /**
     * An abandoned checkout is not a billing relationship. Counting every
     * subscription row made a funnel permanently undeletable because somebody
     * once opened the payment sheet and walked away.
     */
    test('an abandoned or expired mandate that never billed does NOT block deletion', async () => {
        const funnel = await draftFunnel();
        const base = {
            student_id: new mongoose.Types.ObjectId(), user_id: 'u1',
            course_id: new mongoose.Types.ObjectId(), funnel_id: funnel._id,
            razorpay_plan_id: 'plan_test', upfront_amount_paise: 9900,
            recurring_amount_paise: 89900, mandate_max_paise: 150000, total_count: 120,
            start_at: new Date(), expire_by: new Date(Date.now() + 86400000), paid_count: 0,
        };
        await RazorpaySubscription.create({ ...base, razorpay_subscription_id: `sub_${uniq()}`, state: 'created' });
        await RazorpaySubscription.create({ ...base, razorpay_subscription_id: `sub_${uniq()}`, state: 'expired' });
        await RazorpaySubscription.create({ ...base, razorpay_subscription_id: `sub_${uniq()}`, state: 'cancelled' });

        const check = await request(app).get(`/api/funnel/delete-check/${funnel._id}`)
            .set('Authorization', `Bearer ${adminToken}`).expect(200);
        expect(check.body.data.subscription_count).toBe(0);
        expect(check.body.data.can_hard_delete).toBe(true);

        await purge(funnel._id).expect(200);
    });

    test('a cancelled mandate that DID bill still blocks — the trail must survive', async () => {
        const funnel = await draftFunnel();
        await RazorpaySubscription.create({
            student_id: new mongoose.Types.ObjectId(), user_id: 'u1',
            course_id: new mongoose.Types.ObjectId(), funnel_id: funnel._id,
            razorpay_subscription_id: `sub_${uniq()}`, razorpay_plan_id: 'plan_test',
            upfront_amount_paise: 9900, recurring_amount_paise: 89900, mandate_max_paise: 150000,
            total_count: 120, state: 'cancelled', paid_count: 2,
            start_at: new Date(), expire_by: new Date(Date.now() + 86400000),
        });

        const res = await request(app).delete(`/api/funnel/purge-funnel/${funnel._id}`)
            .set('Authorization', `Bearer ${adminToken}`)
            .send({ confirm_slug: funnel.slug });
        expect(res.status).toBe(409);
        expect(res.body.error?.[0]?.can_force_delete).toBe(false);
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

/**
 * The free demo class offered by the exit-intent popup.
 *
 * Two properties matter. The demo link must be a per-recipient EXPIRING link,
 * because the demo is paid content and a forwarded link would spread it. And
 * the "Continue my plan" button must carry "<slug>/plan", because a WhatsApp
 * url button appends its variable to a base fixed at approval time — get that
 * value wrong and the button 404s for every recipient.
 */
describe('POST /api/funnel/request-demo/:key', () => {
    let ShortLink: typeof import('@/models/ShortLink/shortLink.model').default;
    let msg91: typeof import('@/services/Msg91/sendMsg91Otp.service');

    beforeAll(async () => {
        ShortLink = (await import('@/models/ShortLink/shortLink.model')).default;
        msg91 = await import('@/services/Msg91/sendMsg91Otp.service');
    });

    afterEach(async () => {
        await ShortLink.deleteMany({});
        vi.restoreAllMocks();
    });

    const publishedWithDemo = async (demoUrl = 'https://event.webinarjam.com/go/live/abc') => {
        const course = await makeCourse();
        const gen = await generate({ course_id: String(course._id), demo_video_url: demoUrl });
        const funnel = gen.body.data.funnel;
        await request(app).post(`/api/funnel/publish-funnel/${funnel._id}`)
            .set('Authorization', `Bearer ${adminToken}`).expect(200);
        return funnel;
    };

    const ask = (key: string, token = studentToken) =>
        request(app).post(`/api/funnel/request-demo/${key}`).set('Authorization', `Bearer ${token}`);

    test('requires authentication — the number comes from the session', async () => {
        const funnel = await publishedWithDemo();
        await request(app).post(`/api/funnel/request-demo/${funnel.slug}`).expect(401);
    });

    test('refuses when the funnel has no demo configured', async () => {
        const course = await makeCourse();
        const gen = await generate({ course_id: String(course._id) });
        await request(app).post(`/api/funnel/publish-funnel/${gen.body.data.funnel._id}`)
            .set('Authorization', `Bearer ${adminToken}`).expect(200);

        const res = await ask(gen.body.data.funnel.slug);
        expect(res.status).toBe(409);
        expect(res.body.message).toMatch(/no demo class/i);
    });

    test('sends the demo as an expiring link and the plan link as "<slug>/plan"', async () => {
        const { default: FunnelDemoService } = await import('@/services/Funnel/funnelDemo.service');
        const sendSpy = vi.spyOn(msg91, 'sendMsg91WaTemplate')
            .mockResolvedValue({ success: true, status: 200, message: 'ok', data: null } as never);

        const funnel = await publishedWithDemo('https://event.webinarjam.com/go/live/xyz');
        const svc = new FunnelDemoService();
        const result = await svc.requestDemo(studentId, funnel.slug);

        expect(result.success).toBe(true);

        // An expiring row exists for the DEMO url, per recipient.
        const link = await ShortLink.findOne({ original_url: 'https://event.webinarjam.com/go/live/xyz' });
        expect(link).not.toBeNull();
        expect(link!.expires_at.getTime()).toBeGreaterThan(Date.now());

        // button_1 is the token (base is <LINK_BASE_URL>/r/), button_2 is the
        // plan path (base is <LINK_BASE_URL>/f/). Neither is a full URL.
        const opts = sendSpy.mock.calls[0]?.[2] as any;
        expect(opts.buttonValue).toBe(link!.token);
        expect(opts.buttonValue).not.toContain('http');
        expect(opts.buttonValue2).toBe(`${funnel.slug}/plan`);
        // Three body variables — the org-name one was removed from the template.
        expect(opts.bodyValues).toHaveLength(3);
        expect(opts.bodyValues[2]).toBe('₹99');
    });

    test('the plan button value is the path, never a full URL', async () => {
        const { planButtonValue } = await import('@/services/Funnel/funnelDemo.service');
        expect(planButtonValue('prenatal2')).toBe('prenatal2/plan');
        expect(planButtonValue('prenatal2')).not.toContain('http');
    });
});

describe('GET /api/funnel/my-answers/:key', () => {
    let FunnelLead: typeof import('@/models/Funnel/funnelLead.model').default;

    beforeAll(async () => {
        FunnelLead = (await import('@/models/Funnel/funnelLead.model')).default;
    });
    afterEach(async () => { await FunnelLead.deleteMany({}); });

    const published = async () => {
        const course = await makeCourse();
        const gen = await generate({ course_id: String(course._id) });
        await request(app).post(`/api/funnel/publish-funnel/${gen.body.data.funnel._id}`)
            .set('Authorization', `Bearer ${adminToken}`).expect(200);
        return gen.body.data.funnel;
    };

    test('requires authentication', async () => {
        const funnel = await published();
        await request(app).get(`/api/funnel/my-answers/${funnel.slug}`).expect(401);
    });

    /**
     * The whole point: without this the plan screen renders week 24 for
     * everyone, which is wrong data rather than merely generic.
     */
    test("returns the caller's own answers, week and due date", async () => {
        const funnel = await published();
        await FunnelLead.create({
            profile_id: studentId,
            funnel_id: funnel._id,
            funnel_slug: funnel.slug,
            week: 32,
            answers: [
                { question_key: 'concern', answer: 'sleep' },
                { question_key: 'restriction', answer: 'some' },
                { question_key: 'due_date', answer: '2026-04-12' },
                { question_key: 'week', answer: '32' },
            ],
        });

        const res = await request(app).get(`/api/funnel/my-answers/${funnel.slug}`)
            .set('Authorization', `Bearer ${studentToken}`).expect(200);

        expect(res.body.data.week).toBe(32);
        expect(res.body.data.due_date).toBe('2026-04-12');
        expect(res.body.data.answers).toEqual({ concern: 'sleep', restriction: 'some' });
        // week and due_date travel in their own fields, not the answers map.
        expect(res.body.data.answers.week).toBeUndefined();
    });

    test('never returns another visitor\'s answers', async () => {
        const funnel = await published();
        await FunnelLead.create({
            profile_id: new mongoose.Types.ObjectId(), // somebody else
            funnel_id: funnel._id, funnel_slug: funnel.slug, week: 12,
            answers: [{ question_key: 'concern', answer: 'sleep' }],
        });

        const res = await request(app).get(`/api/funnel/my-answers/${funnel.slug}`)
            .set('Authorization', `Bearer ${studentToken}`).expect(200);
        expect(res.body.data.week).toBeNull();
        expect(res.body.data.answers).toEqual({});
    });

    test('an empty result is a 200, not an error — the quiz may never have run here', async () => {
        const funnel = await published();
        const res = await request(app).get(`/api/funnel/my-answers/${funnel.slug}`)
            .set('Authorization', `Bearer ${studentToken}`).expect(200);
        expect(res.body.data).toEqual({ answers: {}, week: null, due_date: null });
    });
});

describe('class languages (one course per language)', () => {
    const update = (id: string, body: Record<string, unknown>, token = adminToken) =>
        request(app).put(`/api/funnel/update-funnel/${id}`).set('Authorization', `Bearer ${token}`).send(body);
    const withBatch = async (courseId: unknown, times: string[]) => {
        const batch = await Batch.create({
            course_id: courseId, title: `Batch ${times.join(',')}`, max_students: 30,
            start_date: new Date(Date.now() + 86400000), end_date: new Date(Date.now() + 30 * 86400000),
        });
        // One slot per weekday: a batch has at most one session a day.
        const slots = await BatchSchedule.create(times.map((t, i) => ({
            batch_id: batch._id, day_of_week: i + 1, start_time: t,
            end_time: `${String((Number(t.slice(0, 2)) + 1) % 24).padStart(2, '0')}:${t.slice(3)}`,
        })));
        await Batch.findByIdAndUpdate(batch._id, { schedule: slots.map((s) => s._id) });
        return batch;
    };
    const setup = async () => {
        const hindi = await makeCourse({ title: 'Prenatal Hindi' });
        const english = await makeCourse({ title: 'Prenatal English' });
        const marathi = await makeCourse({ title: 'Prenatal Marathi' });
        const hindiBatch = await withBatch(hindi._id, ['06:30', '19:00']);
        await withBatch(english._id, ['07:00']);
        await withBatch(marathi._id, ['18:00']);
        const gen = await generate({ course_id: String(hindi._id) });
        return { id: gen.body.data.funnel._id as string, hindi, english, marathi, hindiBatch };
    };

    test('saves three languages, each with its own course\'s batch times, and the public page shows them', async () => {
        const { id, hindi, english, marathi, hindiBatch } = await setup();
        const res = await update(id, { language_options: [
            { label: 'Hindi', course_id: String(hindi._id) },
            { label: 'English', course_id: String(english._id) },
            { label: 'Marathi', course_id: String(marathi._id) },
        ] });

        expect(res.status).toBe(200);
        const options = res.body.data.funnel.language_options;
        expect(options.map((o: any) => [o.id, o.label])).toEqual([['hindi', 'Hindi'], ['english', 'English'], ['marathi', 'Marathi']]);
        expect(options[0].batch_options.map((b: any) => [b.label, String(b.batch_id)]))
            .toEqual([['6:30 AM', String(hindiBatch._id)], ['7:00 PM', String(hindiBatch._id)]]);
        expect(options[2].batch_options.map((b: any) => b.label)).toEqual(['6:00 PM']);

        const funnel = await Funnel.findById(id);
        await Funnel.updateOne({ _id: id }, { status: 'published', published_at: new Date() });
        const pub = await request(app).get(`/api/funnel/public-funnel/${funnel!.slug}`).expect(200);
        expect(pub.body.data.language_options.map((o: any) => o.course_id))
            .toEqual([String(hindi._id), String(english._id), String(marathi._id)]);
    });

    test('a price edit alone leaves the languages untouched; [] removes them', async () => {
        const { id, hindi, english } = await setup();
        await update(id, { language_options: [
            { label: 'Hindi', course_id: String(hindi._id) }, { label: 'English', course_id: String(english._id) },
        ] }).expect(200);

        await update(id, { recurring_amount: 1100 }).expect(200);
        expect((await Funnel.findById(id).lean())!.language_options).toHaveLength(2);

        await update(id, { language_options: [] }).expect(200);
        expect((await Funnel.findById(id).lean())!.language_options).toEqual([]);
    });

    test('refuses what would break checkout, and saves nothing', async () => {
        const { id, hindi, english } = await setup();
        const noBatches = await makeCourse({ title: 'Prenatal Tamil' });
        const cases: [unknown[], RegExp][] = [
            [[{ label: 'Hindi', course_id: String(hindi._id) }], /at least two/],
            [[{ label: 'Hindi', course_id: String(hindi._id) }, { label: 'Tamil', course_id: String(noBatches._id) }], /no batch with a class time/],
            [[{ label: 'Hindi', course_id: String(hindi._id) }, { label: 'English', course_id: String(hindi._id) }], /another language already uses/],
            [[{ label: 'Hindi', course_id: String(hindi._id) }, { label: 'hindi', course_id: String(english._id) }], /listed twice/],
            [[{ label: 'Hindi', course_id: String(hindi._id) }, { label: '', course_id: String(english._id) }], /needs a name/],
            [[{ label: 'Hindi', course_id: String(hindi._id) }, { label: 'English', course_id: 'nope' }], /Pick a course for English/],
            [[{ label: 'Hindi', course_id: String(hindi._id) }, { label: 'English', course_id: String(new mongoose.Types.ObjectId()) }], /not found/],
        ];
        for (const [rows, message] of cases) {
            const res = await update(id, { language_options: rows });
            expect(res.status).toBe(400);
            expect(res.body.message).toMatch(message);
        }
        expect((await Funnel.findById(id).lean())!.language_options).toEqual([]);
    });

    test('without a funnel price, a language course with no monthly price is refused', async () => {
        const { id, hindi } = await setup();
        const unpriced = await makeCourse({ title: 'Prenatal Bengali', price: [] });
        await withBatch(unpriced._id, ['08:00']);
        await Funnel.updateOne({ _id: id }, { $set: { 'offer.recurring_amount': 0 } });
        const res = await update(id, { language_options: [
            { label: 'Hindi', course_id: String(hindi._id) }, { label: 'Bengali', course_id: String(unpriced._id) },
        ] });
        expect(res.status).toBe(400);
        expect(res.body.message).toMatch(/no monthly price/);
    });

    test('a resync refreshes each language\'s batch times and keeps its id', async () => {
        const { id, hindi, english } = await setup();
        await update(id, { language_options: [
            { label: 'Hindi', course_id: String(hindi._id) }, { label: 'English', course_id: String(english._id) },
        ] }).expect(200);
        await Funnel.updateOne({ _id: id }, { $set: { 'language_options.1.id': 'en' } });
        await withBatch(english._id, ['20:00']);

        await request(app).post(`/api/funnel/resync-funnel/${id}`).set('Authorization', `Bearer ${adminToken}`).expect(200);
        const english2 = (await Funnel.findById(id).lean())!.language_options![1];
        expect(english2.id).toBe('en');
        expect(english2.batch_options.map((b: any) => b.label)).toEqual(['7:00 AM', '8:00 PM']);
    });

    test('the course list can look up exact courses by id, for the names of the ones already picked', async () => {
        const { hindi, marathi } = await setup();
        const res = await request(app).get(`/api/funnel/course-options?ids=${hindi._id},${marathi._id},junk`)
            .set('Authorization', `Bearer ${adminToken}`).expect(200);
        expect(res.body.data.courses.map((c: any) => c.title).sort()).toEqual(['Prenatal Hindi', 'Prenatal Marathi']);
    });

    test('rejects a non-admin', async () => {
        const { id, hindi, english } = await setup();
        const res = await update(id, { language_options: [
            { label: 'Hindi', course_id: String(hindi._id) }, { label: 'English', course_id: String(english._id) },
        ] }, studentToken);
        expect(res.status).toBe(403);
    });
});
