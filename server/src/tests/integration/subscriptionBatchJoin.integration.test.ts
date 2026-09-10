import { describe, test, expect, beforeAll, afterAll, afterEach } from 'vitest';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';

/**
 * Batch join after a mandate is authorised — ISOLATED integration test.
 *
 * A funnel is a snapshot, so the batch id it hands to checkout was frozen when
 * the funnel was generated and the batch behind it may since have been deleted.
 * The property under test is what happens then: a student who has PAID must
 * never be silently recorded as joined to a batch that no longer exists, because
 * reconciliation skips rows already flagged joined and nothing would ever look
 * at them again.
 */

let mongo: MongoMemoryServer;
let Batch: typeof import('@/models/Courses/batches.model').default;
let RazorpaySubscription: typeof import('@/models/Payments/subscription.model').default;
let repo: InstanceType<typeof import('@/repository/Payments/subscriptions.repository').default>;

let studentId: mongoose.Types.ObjectId;
let courseId: mongoose.Types.ObjectId;

beforeAll(async () => {
    process.env.RAZORPAY_KEY_ID = process.env.RAZORPAY_KEY_ID || 'rzp_test_dummy';
    process.env.RAZORPAY_KEY_SECRET = process.env.RAZORPAY_KEY_SECRET || 'dummy_secret';

    mongo = await MongoMemoryServer.create();
    await mongoose.connect(mongo.getUri());

    Batch = (await import('@/models/Courses/batches.model')).default;
    RazorpaySubscription = (await import('@/models/Payments/subscription.model')).default;
    const Repo = (await import('@/repository/Payments/subscriptions.repository')).default;
    repo = new Repo();

    studentId = new mongoose.Types.ObjectId();
    courseId = new mongoose.Types.ObjectId();
});

afterAll(async () => {
    await mongoose.disconnect();
    await mongo.stop();
});

afterEach(async () => {
    await Batch.deleteMany({});
    await RazorpaySubscription.deleteMany({});
});

const makeSubscription = (batchId: mongoose.Types.ObjectId | null) =>
    RazorpaySubscription.create({
        student_id: studentId,
        user_id: String(studentId),
        course_id: courseId,
        razorpay_subscription_id: `sub_${Math.random().toString(36).slice(2, 12)}`,
        razorpay_plan_id: 'plan_test',
        upfront_amount_paise: 9900,
        recurring_amount_paise: 100000,
        mandate_max_paise: 150000,
        total_count: 120,
        state: 'active',
        start_at: new Date(),
        expire_by: new Date(Date.now() + 30 * 86400000),
        batch_id: batchId,
    });

describe('joinPickedBatch', () => {
    test('adds the student to the batch they picked, and is idempotent', async () => {
        const batch = await Batch.create({
            course_id: courseId, title: '6:30 AM', max_students: 30,
            start_date: new Date(), end_date: new Date(Date.now() + 30 * 86400000),
        });
        const sub = await makeSubscription(batch._id as mongoose.Types.ObjectId);

        await repo.joinPickedBatch(sub);

        let saved = await Batch.findById(batch._id);
        expect(saved?.students?.map(String)).toContain(String(studentId));
        expect((await RazorpaySubscription.findById(sub._id))?.batch_joined).toBe(true);

        // Re-running (reconciliation, a replayed webhook) must not duplicate.
        await repo.joinPickedBatch(await RazorpaySubscription.findById(sub._id) as never);
        saved = await Batch.findById(batch._id);
        expect(saved?.students?.filter((s) => String(s) === String(studentId))).toHaveLength(1);
    });

    /**
     * Regression: this used to set batch_joined unconditionally, so a paying
     * customer whose batch had been deleted was recorded as joined to nothing —
     * permanently, and with no signal to ops.
     */
    test('leaves the subscription unjoined when the picked batch no longer exists', async () => {
        const deletedBatchId = new mongoose.Types.ObjectId();
        const sub = await makeSubscription(deletedBatchId);

        await repo.joinPickedBatch(sub);

        const saved = await RazorpaySubscription.findById(sub._id);
        // Still false, so it stays visible as needing a manual assignment.
        expect(saved?.batch_joined).toBe(false);
    });

    test('does nothing when no batch was picked', async () => {
        const sub = await makeSubscription(null);
        await repo.joinPickedBatch(sub);
        expect((await RazorpaySubscription.findById(sub._id))?.batch_joined).toBe(false);
    });
});

/**
 * The status poll must not depend on the webhook arriving.
 *
 * Razorpay cannot reach a developer's localhost at all, and in production a
 * webhook can be delayed or dropped. Either way the 'paying' screen would spin
 * forever after a payment that actually succeeded, so the poll asks Razorpay
 * directly while nothing has confirmed the mandate yet.
 */
describe('status poll self-heals without a webhook', () => {
    let SubscriptionsService: typeof import('@/services/Payments/subscriptions.service').default;

    beforeAll(async () => {
        SubscriptionsService = (await import('@/services/Payments/subscriptions.service')).default;
    });

    const AUTHENTICATED = { id: 'sub_POLLTEST01', status: 'authenticated', paid_count: 1, current_end: Math.floor(Date.now() / 1000) + 2592000 };

    test('fetches from Razorpay when the local state is still "created"', async () => {
        const sub = await RazorpaySubscription.create({
            student_id: studentId, user_id: String(studentId), course_id: courseId,
            razorpay_subscription_id: 'sub_POLLTEST01', razorpay_plan_id: 'plan_x',
            upfront_amount_paise: 9900, recurring_amount_paise: 89900, mandate_max_paise: 150000,
            total_count: 120, state: 'created', start_at: new Date(),
            expire_by: new Date(Date.now() + 30 * 864e5),
        });

        const svc = new SubscriptionsService();
        // Stand in for Razorpay: no webhook ever arrives in this scenario.
        (svc as any).razorpay = { subscriptions: { fetch: async () => AUTHENTICATED } };

        const res = await svc.getStatus(String(sub._id), String(studentId));

        expect(res.success).toBe(true);
        expect((res.data as any).state).toBe('authenticated');
        expect((res.data as any).upfrontCaptured).toBe(true);
        // And it was persisted, so the next poll needs no second fetch.
        expect((await RazorpaySubscription.findById(sub._id))!.state).toBe('authenticated');
    });

    test('does not re-fetch on every poll — a 2s loop must not flood Razorpay', async () => {
        const sub = await RazorpaySubscription.create({
            student_id: studentId, user_id: String(studentId), course_id: courseId,
            razorpay_subscription_id: 'sub_POLLTEST02', razorpay_plan_id: 'plan_x',
            upfront_amount_paise: 9900, recurring_amount_paise: 89900, mandate_max_paise: 150000,
            total_count: 120, state: 'created', start_at: new Date(),
            expire_by: new Date(Date.now() + 30 * 864e5),
            last_synced_at: new Date(), // just synced
        });

        let calls = 0;
        const svc = new SubscriptionsService();
        (svc as any).razorpay = { subscriptions: { fetch: async () => { calls++; return AUTHENTICATED; } } };

        await svc.getStatus(String(sub._id), String(studentId));
        expect(calls).toBe(0);
    });

    test('a Razorpay outage never fails the poll — local state is still a true answer', async () => {
        const sub = await RazorpaySubscription.create({
            student_id: studentId, user_id: String(studentId), course_id: courseId,
            razorpay_subscription_id: 'sub_POLLTEST03', razorpay_plan_id: 'plan_x',
            upfront_amount_paise: 9900, recurring_amount_paise: 89900, mandate_max_paise: 150000,
            total_count: 120, state: 'created', start_at: new Date(),
            expire_by: new Date(Date.now() + 30 * 864e5),
        });

        const svc = new SubscriptionsService();
        (svc as any).razorpay = { subscriptions: { fetch: async () => { throw new Error('razorpay down'); } } };

        const res = await svc.getStatus(String(sub._id), String(studentId));
        expect(res.success).toBe(true);
        expect((res.data as any).state).toBe('created');
    });
});

/**
 * The status poll runs every ~2s during precisely the window the
 * `subscription.authenticated` webhook lands in, and both call
 * handleAuthenticated. {student_id, course_id} is deliberately non-unique, so
 * whichever loses the race must still not create a second enrollment for a
 * customer who paid once.
 */
describe('handleAuthenticated is safe when the poll and the webhook collide', () => {
    let Enrollment: typeof import('@/models/EnrollmentAndStudentManagement/enrollments.model').default;
    let repo2: InstanceType<typeof import('@/repository/Payments/subscriptions.repository').default>;

    beforeAll(async () => {
        Enrollment = (await import('@/models/EnrollmentAndStudentManagement/enrollments.model')).default;
        const Repo = (await import('@/repository/Payments/subscriptions.repository')).default;
        repo2 = new Repo();
        // The race is prevented by a unique index, so the index has to be built
        // before the assertions mean anything.
        await Enrollment.init();
    });

    const authEntity = (id: string) => ({
        payload: { subscription: { entity: { id, status: 'authenticated', paid_count: 1 } } }
    });

    test('concurrent callers leave exactly one enrollment', async () => {
        // Repeat: a race that only shows up on unlucky timing must not pass by
        // luck. This failed on CI at 2 callers x 1 run before the unique index.
        for (let round = 0; round < 5; round++) {
            const student = new mongoose.Types.ObjectId();
            const course = new mongoose.Types.ObjectId();
            const rzpId = `sub_RACE_${round}`;

            const sub = await RazorpaySubscription.create({
                student_id: student, user_id: String(student), course_id: course,
                razorpay_subscription_id: rzpId, razorpay_plan_id: 'plan_x',
                upfront_amount_paise: 9900, recurring_amount_paise: 89900, mandate_max_paise: 150000,
                total_count: 120, state: 'created', start_at: new Date(),
                expire_by: new Date(Date.now() + 30 * 864e5),
            });

            // Four independent in-memory copies, exactly as the webhook, the
            // status poll and the reconciliation cron each load the row.
            const copies = await Promise.all(
                [0, 1, 2, 3].map(() => RazorpaySubscription.findById(sub._id))
            );

            await Promise.all(copies.map((c, i) =>
                repo2.handleAuthenticated(c as never, authEntity(rzpId), `caller:${i}`)
            ));

            const rows = await Enrollment.find({ student_id: student, course_id: course });
            expect(rows).toHaveLength(1);
            expect(rows[0].status).toBe('active');
            expect(rows[0].payment_status).toBe('paid');
            expect(String((await RazorpaySubscription.findById(sub._id))!.enrollment_id)).toBe(String(rows[0]._id));
        }
    });

    test('re-running over an existing enrollment updates it rather than adding one', async () => {
        const student = new mongoose.Types.ObjectId();
        const course = new mongoose.Types.ObjectId();
        await Enrollment.deleteMany({ student_id: student });
        // A prior manual/one-time enrollment already exists.
        await Enrollment.create({ student_id: student, course_id: course, status: 'pending', payment_status: 'pending' });

        const sub = await RazorpaySubscription.create({
            student_id: student, user_id: String(student), course_id: course,
            razorpay_subscription_id: 'sub_RACE02', razorpay_plan_id: 'plan_x',
            upfront_amount_paise: 9900, recurring_amount_paise: 89900, mandate_max_paise: 150000,
            total_count: 120, state: 'created', start_at: new Date(),
            expire_by: new Date(Date.now() + 30 * 864e5),
        });

        await repo2.handleAuthenticated(sub as never, authEntity('sub_RACE02'), 'webhook:evt_2');

        const rows = await Enrollment.find({ student_id: student, course_id: course });
        expect(rows).toHaveLength(1);
        expect(rows[0].status).toBe('active');
        expect(rows[0].payment_status).toBe('paid');
    });
});
