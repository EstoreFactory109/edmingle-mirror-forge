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
