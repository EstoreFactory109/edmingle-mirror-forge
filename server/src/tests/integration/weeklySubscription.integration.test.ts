import { describe, test, expect, beforeAll, afterAll, afterEach } from 'vitest';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';

/**
 * "₹99 every week until cancelled", end to end through the real checkout path
 * against an in-memory Mongo, with Razorpay stood in for.
 *
 * What must hold:
 *   - a weekly funnel creates a WEEKLY Razorpay plan, a fixed-length mandate,
 *     the ₹99 upfront addon, and a local row marked weekly;
 *   - a monthly funnel is exactly what it was before;
 *   - a lost charge webhook does not leave a weekly payer locked out.
 */

let mongo: MongoMemoryServer;
let RazorpaySubscription: any;
let RazorpayPlan: any;
let Enrollment: any;
let SubscriptionsService: any;
let Repo: any;
const db = () => mongoose.connection.db!;
const oid = () => new mongoose.Types.ObjectId();
const DAY = 864e5;

beforeAll(async () => {
    process.env.RAZORPAY_KEY_ID = process.env.RAZORPAY_KEY_ID || 'rzp_test_dummy';
    process.env.RAZORPAY_KEY_SECRET = process.env.RAZORPAY_KEY_SECRET || 'dummy_secret';
    mongo = await MongoMemoryServer.create();
    await mongoose.connect(mongo.getUri());
    RazorpaySubscription = (await import('@/models/Payments/subscription.model')).default;
    RazorpayPlan = (await import('@/models/Payments/razorpay_plan.model')).default;
    Enrollment = (await import('@/models/EnrollmentAndStudentManagement/enrollments.model')).default;
    SubscriptionsService = (await import('@/services/Payments/subscriptions.service')).default;
    Repo = (await import('@/repository/Payments/subscriptions.repository')).default;
}, 120000);

afterAll(async () => {
    await mongoose.disconnect();
    await mongo?.stop();
});

afterEach(async () => {
    for (const c of ['courses', 'funnels', 'profiles', 'razorpay_subscriptions', 'razorpayplans', 'enrollments']) {
        await db().collection(c).deleteMany({});
    }
});

/** Razorpay stand-in that records what we asked it to create. */
const fakeRazorpay = () => {
    const calls: { plans: any[]; subscriptions: any[] } = { plans: [], subscriptions: [] };
    return {
        calls,
        client: {
            plans: { create: async (body: any) => { calls.plans.push(body); return { id: `plan_${calls.plans.length}` }; } },
            subscriptions: {
                create: async (body: any) => {
                    calls.subscriptions.push(body);
                    return { id: `sub_${calls.subscriptions.length}`, status: 'created', total_count: body.total_count, remaining_count: body.total_count, short_url: 'https://rzp.io/x' };
                }
            }
        }
    };
};

const seed = async (interval: 'weekly' | 'monthly', recurringPaise: number) => {
    const courseId = oid(), funnelId = oid(), profileId = oid();
    await db().collection('courses').insertOne({ _id: courseId, title: 'Prenatal Onwards Care', price: [], is_published: true });
    await db().collection('funnels').insertOne({
        _id: funnelId, course_id: courseId, slug: `f-${interval}`, status: 'published', language_options: [],
        content: { batch_options: [] },
        offer: {
            currency: 'INR', first_period_amount: 9900, first_period_days: 7, recurring_amount: recurringPaise,
            recurring_interval: interval, mandate_max_amount: recurringPaise, total_count: 120,
            auth_window_minutes: 30, grace_days: 3, plan_code: 'p101_w1'
        }
    });
    await db().collection('profiles').insertOne({
        _id: profileId, first_name: 'Priya', phone: '919876543210', email: 'p@x.invalid', role: 'student',
        // Due in ~4 months: decides the MONTHLY mandate length, must not touch the weekly one.
        due_date: new Date(Date.now() + 120 * DAY)
    });
    return { courseId, funnelId, profileId };
};

describe('checkout on a weekly funnel', () => {
    test('weekly ₹99 plan, ₹99 upfront, 104 debits, row marked weekly', async () => {
        const { courseId, funnelId, profileId } = await seed('weekly', 9900);
        const svc = new SubscriptionsService();
        const rzp = fakeRazorpay();
        (svc as any).razorpay = rzp.client;

        const res = await svc.createFunnelSubscription(String(profileId), { course_id: String(courseId), funnel_id: String(funnelId) });

        expect(res.success).toBe(true);
        expect(rzp.calls.plans[0]).toMatchObject({ period: 'weekly', interval: 1, item: { amount: 9900 } });
        expect(rzp.calls.plans[0].item.name).toContain('weekly');

        const created = rzp.calls.subscriptions[0];
        expect(created.total_count).toBe(104);
        expect(created.addons[0].item.amount).toBe(9900);
        expect(created.notes.billing_interval).toBe('weekly');
        // First weekly debit on day 8, same as the monthly shape.
        expect(created.start_at * 1000).toBeGreaterThan(Date.now() + 6.9 * DAY);

        const row = await RazorpaySubscription.findOne({ student_id: profileId }).lean();
        expect(row).toMatchObject({ billing_interval: 'weekly', recurring_amount_paise: 9900, upfront_amount_paise: 9900, total_count: 104 });
        expect(res.data.recurringInterval).toBe('weekly');

        const plan = await RazorpayPlan.findOne({ amount_paise: 9900 }).lean();
        expect(plan.period).toBe('weekly');
    });

    test('a monthly funnel is unchanged: monthly plan, mandate sized to the due date', async () => {
        const { courseId, funnelId, profileId } = await seed('monthly', 100000);
        const svc = new SubscriptionsService();
        const rzp = fakeRazorpay();
        (svc as any).razorpay = rzp.client;

        await svc.createFunnelSubscription(String(profileId), { course_id: String(courseId), funnel_id: String(funnelId) });

        expect(rzp.calls.plans[0]).toMatchObject({ period: 'monthly', item: { amount: 100000 } });
        expect(rzp.calls.subscriptions[0].total_count).toBeLessThan(10);
        const row = await RazorpaySubscription.findOne({ student_id: profileId }).lean();
        expect(row.billing_interval).toBe('monthly');
    });

    test('weekly and monthly plans at the same amount never share a cached plan', async () => {
        await RazorpayPlan.create({ amount_paise: 9900, currency: 'INR', period: 'monthly', interval: 1, razorpay_plan_id: 'plan_old_monthly' });
        const { courseId, funnelId, profileId } = await seed('weekly', 9900);
        const svc = new SubscriptionsService();
        const rzp = fakeRazorpay();
        (svc as any).razorpay = rzp.client;

        await svc.createFunnelSubscription(String(profileId), { course_id: String(courseId), funnel_id: String(funnelId) });

        expect(rzp.calls.subscriptions[0].plan_id).not.toBe('plan_old_monthly');
        expect(rzp.calls.plans).toHaveLength(1);
    });
});

describe('reconciliation keeps a weekly payer\'s access current', () => {
    const makeActiveWeekly = async (currentEnd: Date, expire: Date) => {
        const studentId = oid(), courseId = oid();
        const enrollment = await Enrollment.collection.insertOne({
            student_id: studentId, course_id: courseId, status: 'active', expire_date: expire,
            enrolled_at: new Date(), payment_status: 'paid'
        });
        const sub = await RazorpaySubscription.create({
            student_id: studentId, user_id: String(studentId), course_id: courseId,
            enrollment_id: enrollment.insertedId,
            razorpay_subscription_id: `sub_${oid()}`, razorpay_plan_id: 'plan_w',
            upfront_amount_paise: 9900, recurring_amount_paise: 9900, billing_interval: 'weekly',
            mandate_max_paise: 9900, total_count: 104, state: 'active',
            start_at: new Date(Date.now() - 14 * DAY), current_end: currentEnd
        });
        return { sub, enrollmentId: enrollment.insertedId };
    };

    test('moves expiry forward to the new cycle end (+ grace), once', async () => {
        const newCycleEnd = new Date(Date.now() + 7 * DAY);
        const { sub, enrollmentId } = await makeActiveWeekly(newCycleEnd, new Date(Date.now() + 1 * DAY));
        const repo = new Repo();

        expect(await repo.extendAccessToCycleEnd(sub)).toBe(true);
        const after = await Enrollment.collection.findOne({ _id: enrollmentId });
        expect(after.expire_date.getTime()).toBeGreaterThan(newCycleEnd.getTime());

        // Idempotent.
        expect(await repo.extendAccessToCycleEnd(sub)).toBe(false);
    });

    test('never shortens access that is already later', async () => {
        const later = new Date(Date.now() + 60 * DAY);
        const { sub, enrollmentId } = await makeActiveWeekly(new Date(Date.now() + 7 * DAY), later);
        const repo = new Repo();

        expect(await repo.extendAccessToCycleEnd(sub)).toBe(false);
        const after = await Enrollment.collection.findOne({ _id: enrollmentId });
        expect(after.expire_date.getTime()).toBe(later.getTime());
    });
});
