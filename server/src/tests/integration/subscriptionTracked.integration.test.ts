import { describe, test, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';

/**
 * The browser's "I fired the ₹99 ad tags" breadcrumb.
 *
 * It is how we tell a purchase tag that never ran from one the ad platform
 * dropped, so it must record the FIRST report only, only for the mandate's
 * owner, and never fail the caller.
 */

let mongo: MongoMemoryServer;
let Sub: any;
let svc: any;

const oid = () => new mongoose.Types.ObjectId();

beforeAll(async () => {
    process.env.RAZORPAY_KEY_ID = process.env.RAZORPAY_KEY_ID || 'rzp_test_dummy';
    process.env.RAZORPAY_KEY_SECRET = process.env.RAZORPAY_KEY_SECRET || 'dummy_secret';
    mongo = await MongoMemoryServer.create();
    await mongoose.connect(mongo.getUri());
    Sub = (await import('@/models/Payments/subscription.model')).default;
    const SubscriptionsService = (await import('@/services/Payments/subscriptions.service')).default;
    svc = new SubscriptionsService();
}, 120000);

afterAll(async () => {
    await mongoose.disconnect();
    await mongo?.stop();
});

beforeEach(async () => {
    await Sub.deleteMany({});
});

const seedSub = async (studentId = oid()) => {
    const id = oid();
    await Sub.collection.insertOne({
        _id: id, student_id: studentId, user_id: String(studentId), course_id: oid(), funnel_id: oid(),
        razorpay_subscription_id: `sub_${id}`, razorpay_plan_id: 'plan_1',
        upfront_amount_paise: 9900, recurring_amount_paise: 100000, total_count: 12, currency: 'INR',
        state: 'authenticated', authenticated_at: new Date(), browser_conversion_at: null,
    });
    return { id: String(id), studentId: String(studentId) };
};

describe('markBrowserTracked', () => {
    test('records when, from where, and which tags fired', async () => {
        const { id, studentId } = await seedSub();
        const res = await svc.markBrowserTracked(id, studentId, { source: 'handler', gtag: true, fbq: false });

        expect(res.success).toBe(true);
        const sub = await Sub.findById(id).lean();
        expect(sub.browser_conversion_at).toBeInstanceOf(Date);
        expect(sub.browser_conversion_source).toBe('handler');
        expect(sub.browser_conversion_tags).toEqual({ gtag: true, fbq: false });
    });

    test('keeps the first report: a later poll does not overwrite the handler', async () => {
        const { id, studentId } = await seedSub();
        await svc.markBrowserTracked(id, studentId, { source: 'handler', gtag: true, fbq: true });
        const first = (await Sub.findById(id).lean()).browser_conversion_at;

        await svc.markBrowserTracked(id, studentId, { source: 'poll', gtag: false, fbq: false });
        const sub = await Sub.findById(id).lean();
        expect(sub.browser_conversion_source).toBe('handler');
        expect(sub.browser_conversion_at).toEqual(first);
        expect(sub.browser_conversion_tags).toEqual({ gtag: true, fbq: true });
    });

    test("another user's mandate is a silent no-op", async () => {
        const { id } = await seedSub();
        const res = await svc.markBrowserTracked(id, String(oid()), { source: 'poll', gtag: true, fbq: true });

        expect(res.success).toBe(true);
        expect((await Sub.findById(id).lean()).browser_conversion_at).toBeNull();
    });

    test('junk input is ignored rather than thrown', async () => {
        const { id, studentId } = await seedSub();
        await expect(svc.markBrowserTracked('not-an-id', studentId, { source: 'poll' })).resolves.toMatchObject({ success: true });
        await svc.markBrowserTracked(id, studentId, { source: 'somewhere-else', gtag: 'yes' });
        expect((await Sub.findById(id).lean()).browser_conversion_at).toBeNull();

        // Non-boolean tag flags are stored as false, never as the raw value.
        await svc.markBrowserTracked(id, studentId, { source: 'poll', gtag: 'yes', fbq: 1 });
        expect((await Sub.findById(id).lean()).browser_conversion_tags).toEqual({ gtag: false, fbq: false });
    });
});
