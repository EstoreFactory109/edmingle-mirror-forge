import { describe, test, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import express, { type Express } from 'express';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';

/**
 * Funnel conversions to Meta (sign-up, ₹99, first month) against a real Mongo,
 * with the Graph API call stubbed. What matters: each is reported exactly once
 * however many code paths see the same payment, a failure is retried, and the
 * event ids line up with what the browser pixel sends.
 */

const sendMock = vi.hoisted(() => vi.fn());
const configured = vi.hoisted(() => ({ value: true }));
vi.mock('@/services/Tracking/metaCapi.service', async () => {
    const actual = await vi.importActual<typeof import('@/services/Tracking/metaCapi.service')>(
        '@/services/Tracking/metaCapi.service',
    );
    return { ...actual, sendMetaConversion: sendMock, isMetaCapiConfigured: () => configured.value };
});
vi.mock('@/services/Msg91/sendMsg91Otp.service', async () => {
    const actual = await vi.importActual<typeof import('@/services/Msg91/sendMsg91Otp.service')>(
        '@/services/Msg91/sendMsg91Otp.service',
    );
    return { ...actual, default: vi.fn().mockResolvedValue({ success: true, status: 200, message: 'mocked' }) };
});

let mongo: MongoMemoryServer;
let app: Express;
let Profile: any;
let FunnelLead: any;
let Sub: any;
let Payment: any;
let PaymentTransaction: any;
let Enrollment: any;
let conversions: typeof import('@/services/Tracking/funnelConversions');
let repo: any;

const oid = () => new mongoose.Types.ObjectId();
const DAY = 864e5;

beforeAll(async () => {
    process.env.JSON_WEB_TOKEN_SECRET = process.env.JSON_WEB_TOKEN_SECRET || 'test-jwt-secret';
    mongo = await MongoMemoryServer.create();
    await mongoose.connect(mongo.getUri());

    Profile = (await import('@/models/Profile/profile.model')).default;
    FunnelLead = (await import('@/models/Funnel/funnelLead.model')).default;
    Sub = (await import('@/models/Payments/subscription.model')).default;
    Payment = (await import('@/models/Payments/payments.model')).default;
    PaymentTransaction = (await import('@/models/Payments/payment_transactions.model')).default;
    Enrollment = (await import('@/models/EnrollmentAndStudentManagement/enrollments.model')).default;
    conversions = await import('@/services/Tracking/funnelConversions');
    const Repo = (await import('@/repository/Payments/subscriptions.repository')).default;
    repo = new Repo();

    const studentRoutes = (await import('@/routes/student/student.routes')).default;
    app = express();
    app.use(cookieParser() as any);
    app.use(express.json());
    app.use('/api/student', studentRoutes);
}, 120000);

afterAll(async () => {
    await mongoose.disconnect();
    await mongo?.stop();
});

beforeEach(async () => {
    sendMock.mockReset();
    sendMock.mockResolvedValue(true);
    configured.value = true;
    await Promise.all([Profile, FunnelLead, Sub, Payment, PaymentTransaction, Enrollment].map((m) => m.deleteMany({})));
});

/** Waits out a fire-and-forget call. */
const settle = async (predicate: () => boolean, ms = 2000) => {
    const end = Date.now() + ms;
    while (!predicate() && Date.now() < end) await new Promise((r) => setTimeout(r, 20));
};

const seedStudent = async (phone = '919876543210') => {
    const id = oid();
    await Profile.collection.insertOne({ _id: id, first_name: 'Ananya', phone, role: 'student', email: `${phone}@x.invalid` });
    return id;
};

const seedLead = async (profileId: mongoose.Types.ObjectId, over: Record<string, unknown> = {}) => {
    const id = oid();
    await FunnelLead.collection.insertOne({
        _id: id, profile_id: profileId, funnel_slug: 'p101-demo', is_new_account: true,
        fbp: 'fb.1.111.222', fbc: 'fb.1.333.CLICK', user_agent: 'Mozilla/5.0 test',
        capi_signup_sent_at: null, createdAt: new Date(), ...over,
    });
    return id;
};

const seedSub = async (studentId: mongoose.Types.ObjectId, over: Record<string, unknown> = {}) => {
    const id = oid();
    await Sub.collection.insertOne({
        _id: id, student_id: studentId, user_id: String(studentId), course_id: oid(), funnel_id: oid(),
        razorpay_subscription_id: `sub_${id}`, razorpay_plan_id: 'plan_1', razorpay_customer_id: 'cust_1',
        upfront_amount_paise: 9900, recurring_amount_paise: 100000, total_count: 120, currency: 'INR', state: 'authenticated',
        authenticated_at: new Date(), conversion_demo_sent_at: null, conversion_first_month_sent_at: null,
        ...over,
    });
    return Sub.findById(id);
};

const calls = () => sendMock.mock.calls.map((c: any[]) => c[0]);

describe('sign-up', () => {
    test('the register route stores the click ids and reports the lead once, keyed on the lead id', async () => {
        const res = await request(app)
            .post('/api/student/funnel-register')
            .set('X-Forwarded-For', '203.0.113.7, 10.0.0.1')
            .send({
                name: 'Ananya', phone: '919876543210', country_code: '91', funnel_slug: 'p101-demo',
                answers: { week: 24 },
                attribution: { gclid: 'G123', fbclid: 'F456', fbp: 'fb.1.1.2', fbc: 'fb.1.3.F456' },
            });
        expect(res.status).toBeLessThan(300);
        await settle(() => sendMock.mock.calls.length > 0);

        const lead = await FunnelLead.findOne({}).lean();
        expect(lead).toMatchObject({ gclid: 'G123', fbclid: 'F456', fbp: 'fb.1.1.2', fbc: 'fb.1.3.F456' });
        expect(lead.capi_signup_sent_at).toBeTruthy();
        expect(res.body.data.leadId).toBe(String(lead._id));

        expect(calls()).toHaveLength(1);
        expect(calls()[0]).toMatchObject({
            kind: 'signup', eventId: String(lead._id), phone: '919876543210',
            funnelSlug: 'p101-demo', clientIp: '203.0.113.7', fbp: 'fb.1.1.2', fbc: 'fb.1.3.F456',
        });
    });

    test('a failed send is released and the sweep retries it', async () => {
        const lead = await seedLead(await seedStudent());
        sendMock.mockResolvedValueOnce(false);

        await conversions.trackFunnelSignup(lead);
        expect((await FunnelLead.findById(lead).lean()).capi_signup_sent_at).toBeNull();

        await conversions.retryPendingConversions();
        expect(calls()).toHaveLength(2);
        expect((await FunnelLead.findById(lead).lean()).capi_signup_sent_at).toBeTruthy();
    });
});

describe('demo paid (the ₹99)', () => {
    test('reported once even when the webhook, the poll and reconciliation all see it', async () => {
        const sub = await seedSub(await seedStudent());
        await seedLead(sub.student_id);

        await Promise.all([1, 2, 3].map(() => conversions.trackDemoPaid(sub._id)));
        expect(calls()).toHaveLength(1);
        expect(calls()[0]).toMatchObject({
            kind: 'demo_paid', eventId: sub.razorpay_subscription_id, value: 99, currency: 'INR',
            externalId: 'cust_1', phone: '919876543210', funnelSlug: 'p101-demo', fbc: 'fb.1.333.CLICK',
        });
    });

    test('the real handleAuthenticated reports it, and a replay does not report it again', async () => {
        const sub = await seedSub(await seedStudent(), {
            state: 'created', authenticated_at: null, start_at: new Date(Date.now() + 7 * DAY),
        });
        const event = {
            payload: {
                subscription: { entity: { id: sub.razorpay_subscription_id, status: 'authenticated', paid_count: 0, customer_id: 'cust_1' } },
                payment: { entity: { id: 'pay_UP1', amount: 9900, currency: 'INR', method: 'upi', created_at: Math.floor(Date.now() / 1000) } },
            },
        };
        await repo.handleAuthenticated(sub, event, 'evt_1');
        await settle(() => sendMock.mock.calls.length > 0);
        await repo.handleAuthenticated(await Sub.findById(sub._id), event, 'evt_1_replay');
        await new Promise((r) => setTimeout(r, 200));

        expect(calls().map((c: any) => c.kind)).toEqual(['demo_paid']);
        expect(calls()[0].eventId).toBe(sub.razorpay_subscription_id);
    });

    test('not for a ₹0 re-subscribe, and not for a non-funnel mandate', async () => {
        const student = await seedStudent();
        const zero = await seedSub(student, { upfront_amount_paise: 0 });
        const app = await seedSub(student, { funnel_id: null });
        await conversions.trackDemoPaid(zero._id);
        await conversions.trackDemoPaid(app._id);
        expect(sendMock).not.toHaveBeenCalled();
    });

    test('nothing is claimed while CAPI is off, so switching it on backfills the week', async () => {
        const sub = await seedSub(await seedStudent());
        configured.value = false;
        await conversions.trackDemoPaid(sub._id);
        await conversions.retryPendingConversions();
        expect(sendMock).not.toHaveBeenCalled();
        expect((await Sub.findById(sub._id).lean()).conversion_demo_sent_at).toBeNull();

        configured.value = true;
        await conversions.retryPendingConversions();
        expect(calls().map((c: any) => c.kind)).toEqual(['demo_paid']);
    });

    test('the sweep leaves events Meta would no longer accept', async () => {
        await seedSub(await seedStudent(), { authenticated_at: new Date(Date.now() - 8 * DAY) });
        await conversions.retryPendingConversions();
        expect(sendMock).not.toHaveBeenCalled();
    });
});

describe('first month paid', () => {
    test('recording the first monthly debit reports it once, with the debit amount', async () => {
        const sub = await seedSub(await seedStudent(), { conversion_demo_sent_at: new Date() });
        await repo.recordDebit(sub, { id: 'pay_M1', amount: 100000, currency: 'INR', method: 'upi' }, 'subscription_recurring');
        await settle(() => sendMock.mock.calls.length > 0);
        await repo.recordDebit(sub, { id: 'pay_M1', amount: 100000, currency: 'INR', method: 'upi' }, 'subscription_recurring');
        await conversions.trackFirstMonthPaid(sub._id);

        expect(calls()).toHaveLength(1);
        expect(calls()[0]).toMatchObject({ kind: 'first_month_paid', eventId: `${sub.razorpay_subscription_id}:1`, value: 1000 });
    });

    test('a mandate already months in is never reported as a first month', async () => {
        const sub = await seedSub(await seedStudent(), { conversion_demo_sent_at: new Date() });
        await repo.recordDebit(sub, { id: 'pay_M1', amount: 100000 }, 'subscription_recurring');
        await settle(() => sendMock.mock.calls.length > 0);
        sendMock.mockReset();
        await Sub.updateOne({ _id: sub._id }, { $set: { conversion_first_month_sent_at: null } });

        await repo.recordDebit(sub, { id: 'pay_M2', amount: 100000 }, 'subscription_recurring');
        await new Promise((r) => setTimeout(r, 200));
        expect(sendMock).not.toHaveBeenCalled();
    });

    test('the upfront ₹99 debit is not a first month', async () => {
        const sub = await seedSub(await seedStudent());
        await repo.recordDebit(sub, { id: 'pay_UP', amount: 9900 }, 'subscription_upfront');
        await new Promise((r) => setTimeout(r, 200));
        expect(calls().filter((c: any) => c.kind === 'first_month_paid')).toHaveLength(0);
    });
});
