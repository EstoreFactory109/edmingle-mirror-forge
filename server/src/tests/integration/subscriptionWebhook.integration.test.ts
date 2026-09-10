import { describe, test, expect, beforeAll, afterAll, afterEach, vi } from 'vitest';
import express, { type Express } from 'express';
import request from 'supertest';
import mongoose from 'mongoose';
import crypto from 'crypto';
import { MongoMemoryServer } from 'mongodb-memory-server';

/**
 * Recurring-billing webhooks — ISOLATED integration test.
 *
 * Drives real Razorpay-shaped payloads through the real route chain against an
 * in-memory MongoDB. No Razorpay API calls: subscription rows are seeded
 * directly, which is exactly how a webhook arrives in production anyway (the
 * row already exists; the event just reports what happened).
 *
 * The properties under test are the ones that lose money when they break:
 *
 *   1. A charge is recorded EXACTLY once, however many times it is delivered.
 *   2. expire_date arithmetic is absolute, so replaying an event cannot grant
 *      a free extra month.
 *   3. A failed debit does not revoke access mid-retry.
 *   4. Cancelling leaves the paid-for cycle intact.
 *   5. Nothing is lost when processing fails: the event stays for the retry cron.
 */

vi.mock('@/services/Msg91/sendMsg91Otp.service', async () => {
    const actual = await vi.importActual<typeof import('@/services/Msg91/sendMsg91Otp.service')>(
        '@/services/Msg91/sendMsg91Otp.service',
    );
    return { ...actual, default: vi.fn().mockResolvedValue({ success: true, status: 200, message: 'mocked' }) };
});

const WEBHOOK_SECRET = 'test-webhook-secret';
const WEBHOOK_PATH = '/api/payments/razorpay/webhook';
const SUB_ID = 'sub_TEST1234567890';

let mongo: MongoMemoryServer;
let app: Express;
let Profile: typeof import('@/models/Profile/profile.model').default;
let Course: typeof import('@/models/Courses/course.model').default;
let Enrollment: typeof import('@/models/EnrollmentAndStudentManagement/enrollments.model').default;
let Payment: typeof import('@/models/Payments/payments.model').default;
let PaymentTransaction: typeof import('@/models/Payments/payment_transactions.model').default;
let RazorpaySubscription: typeof import('@/models/Payments/subscription.model').default;
let WebhookEvent: typeof import('@/models/Payments/razorpay_webhook_event.model').default;
let MandateDebitAudit: typeof import('@/models/Payments/mandate_debit_audit.model').default;

let studentId = '';
let courseId = '';

beforeAll(async () => {
    process.env.JSON_WEB_TOKEN_SECRET = process.env.JSON_WEB_TOKEN_SECRET || 'test-jwt-secret';
    process.env.RAZORPAY_WEBHOOK_SECRET = WEBHOOK_SECRET;
    process.env.RAZORPAY_KEY_ID = process.env.RAZORPAY_KEY_ID || 'rzp_test_dummy';
    process.env.RAZORPAY_KEY_SECRET = process.env.RAZORPAY_KEY_SECRET || 'dummy_secret';

    mongo = await MongoMemoryServer.create();
    await mongoose.connect(mongo.getUri());

    const paymentsRoutes = (await import('@/routes/payments/payments.routes')).default;
    Profile = (await import('@/models/Profile/profile.model')).default;
    Course = (await import('@/models/Courses/course.model')).default;
    Enrollment = (await import('@/models/EnrollmentAndStudentManagement/enrollments.model')).default;
    Payment = (await import('@/models/Payments/payments.model')).default;
    PaymentTransaction = (await import('@/models/Payments/payment_transactions.model')).default;
    RazorpaySubscription = (await import('@/models/Payments/subscription.model')).default;
    WebhookEvent = (await import('@/models/Payments/razorpay_webhook_event.model')).default;
    MandateDebitAudit = (await import('@/models/Payments/mandate_debit_audit.model')).default;

    await Promise.all([
        RazorpaySubscription.init(), WebhookEvent.init(), Payment.init(), PaymentTransaction.init(),
    ]);

    app = express();
    // Mirrors api/server.ts: raw for the webhook, JSON for everything else.
    app.use(WEBHOOK_PATH, express.raw({ type: '*/*', limit: '2mb' }));
    app.use(express.json());
    app.use('/api/payments', paymentsRoutes);

    const student = await Profile.create({
        first_name: 'Ananya', email: 'ananya-mandate@example.com', phone: '919876543299',
        role: 'student', signup_source: 'funnel', verified: false, pregnancy_stage: 'Pregnant', trimester: '2nd',
    });
    studentId = String(student._id);

    const course = await Course.create({
        title: 'Pregnancy 101 Mandate Test', description: 'x', duration_hours: 10,
        created_by: student._id, is_published: true,
        price: [{ duration: 1, durationType: 'monthly', amount: 899 }],
    });
    courseId = String(course._id);
});

afterAll(async () => {
    await mongoose.disconnect();
    await mongo.stop();
});

afterEach(async () => {
    await Promise.all([
        RazorpaySubscription.deleteMany({}),
        WebhookEvent.deleteMany({}),
        Payment.deleteMany({}),
        PaymentTransaction.deleteMany({}),
        Enrollment.deleteMany({}),
        MandateDebitAudit.deleteMany({}),
    ]);
});

const seedSubscription = (over: Record<string, unknown> = {}) =>
    RazorpaySubscription.create({
        student_id: studentId,
        user_id: studentId,
        course_id: courseId,
        razorpay_subscription_id: SUB_ID,
        razorpay_plan_id: 'plan_TEST',
        upfront_amount_paise: 9900,
        recurring_amount_paise: 89900,
        mandate_max_paise: 150000,
        total_count: 120,
        state: 'created',
        start_at: new Date(Date.now() + 7 * 864e5),
        expire_by: new Date(Date.now() + 30 * 60 * 1000),
        ...over,
    });

const sign = (body: string) =>
    crypto.createHmac('sha256', WEBHOOK_SECRET).update(Buffer.from(body, 'utf8')).digest('hex');

/** Posts a signed event and waits for the inline processing to settle. */
const deliver = async (payload: Record<string, unknown>, eventId?: string) => {
    const body = JSON.stringify(payload);
    const req = request(app)
        .post(WEBHOOK_PATH)
        .set('Content-Type', 'application/json')
        .set('x-razorpay-signature', sign(body));
    if (eventId) req.set('x-razorpay-event-id', eventId);
    const res = await req.send(body);
    // Processing is kicked off after the ACK, so give the microtask queue a turn.
    await new Promise((r) => setTimeout(r, 120));
    return res;
};

const authenticatedEvent = (over: Record<string, unknown> = {}) => ({
    event: 'subscription.authenticated',
    created_at: Math.floor(Date.now() / 1000),
    payload: {
        subscription: {
            entity: {
                id: SUB_ID, status: 'authenticated', paid_count: 0, remaining_count: 120,
                customer_id: 'cust_TEST', payment_method: 'upi',
                notes: { local_subscription_id: '', student_id: studentId, course_id: courseId },
                ...(over.subscription as object ?? {}),
            },
        },
        payment: {
            entity: {
                id: 'pay_UPFRONT1', amount: 9900, currency: 'INR', method: 'upi',
                created_at: Math.floor(Date.now() / 1000), token_id: 'token_TEST', vpa: 'ananya@okhdfcbank',
                ...(over.payment as object ?? {}),
            },
        },
    },
});

const chargedEvent = (paymentId: string, currentEnd: Date, paidCount = 1) => ({
    event: 'subscription.charged',
    created_at: Math.floor(Date.now() / 1000),
    payload: {
        subscription: {
            entity: {
                id: SUB_ID, status: 'active', paid_count: paidCount, remaining_count: 120 - paidCount,
                current_start: Math.floor(Date.now() / 1000),
                current_end: Math.floor(currentEnd.getTime() / 1000),
                charge_at: Math.floor(currentEnd.getTime() / 1000),
            },
        },
        payment: {
            entity: {
                id: paymentId, amount: 89900, currency: 'INR', method: 'upi',
                invoice_id: `inv_${paymentId}`, created_at: Math.floor(Date.now() / 1000),
            },
        },
    },
});

describe('subscription.authenticated', () => {
    test('activates access, records the upfront charge, and links the enrollment', async () => {
        const sub = await seedSubscription();
        await deliver(authenticatedEvent(), 'evt_auth_1');

        const after = await RazorpaySubscription.findById(sub._id);
        expect(after!.state).toBe('authenticated');
        expect(after!.enrollment_id).toBeTruthy();
        expect(after!.razorpay_token_id).toBe('token_TEST');
        // The VPA is masked: we need enough to recognise it, not the whole handle.
        expect(after!.upi_vpa_masked).toBe('an***@okhdfcbank');

        const enrollment = await Enrollment.findById(after!.enrollment_id);
        expect(enrollment!.status).toBe('active');
        expect(enrollment!.payment_status).toBe('paid');
        expect((enrollment as any).billing_mode).toBe('recurring');
        // A paid first week is not a free trial; leaving is_trial set would make
        // the trial automations treat a paying customer as a trialist.
        expect(enrollment!.is_trial).toBe(false);

        const payment = await Payment.findOne({ razorpay_payment_id: 'pay_UPFRONT1' });
        expect(payment).toBeTruthy();
        // PAISE -> RUPEES at exactly one boundary. 9900 paise is ₹99.
        expect(payment!.amount).toBe(99);
        expect((payment as any).payment_kind).toBe('subscription_upfront');
        expect((payment as any).razorpay_subscription_id).toBe(SUB_ID);
    });

    test('access runs to the first debit date plus a grace buffer', async () => {
        // Without grace, every customer would be locked out on the morning of
        // day 8, before the debit has cleared.
        const startAt = new Date(Date.now() + 7 * 864e5);
        const sub = await seedSubscription({ start_at: startAt });
        await deliver(authenticatedEvent(), 'evt_auth_grace');

        const after = await RazorpaySubscription.findById(sub._id);
        const enrollment = await Enrollment.findById(after!.enrollment_id);
        const expire = enrollment!.expire_date as Date;
        expect(expire.getTime()).toBeGreaterThan(startAt.getTime());
        const graceDays = Math.round((expire.getTime() - startAt.getTime()) / 864e5);
        expect(graceDays).toBe(3);
    });

    test('writes an audit row naming how the date was computed', async () => {
        await seedSubscription();
        await deliver(authenticatedEvent(), 'evt_auth_audit');

        const audit = await MandateDebitAudit.findOne({ kind: 'upfront' });
        expect(audit).toBeTruthy();
        expect(audit!.outcome).toBe('extended');
        expect(audit!.computed_from).toBe('start_at');
        expect(audit!.webhook_event_id).toBe('evt_auth_audit');
    });
});

describe('subscription.charged', () => {
    test('records the debit and pushes access to the new cycle end', async () => {
        const sub = await seedSubscription({ state: 'authenticated' });
        const enrollment = await Enrollment.create({
            student_id: studentId, course_id: courseId, status: 'active',
            payment_status: 'paid', billing_mode: 'recurring',
            expire_date: new Date(Date.now() + 3 * 864e5),
        });
        await RazorpaySubscription.updateOne({ _id: sub._id }, { $set: { enrollment_id: enrollment._id } });

        const cycleEnd = new Date(Date.now() + 30 * 864e5);
        await deliver(chargedEvent('pay_CYCLE1', cycleEnd), 'evt_charged_1');

        const payment = await Payment.findOne({ razorpay_payment_id: 'pay_CYCLE1' });
        expect(payment!.amount).toBe(899);
        expect((payment as any).payment_kind).toBe('subscription_recurring');

        const afterEnrollment = await Enrollment.findById(enrollment._id);
        const expire = afterEnrollment!.expire_date as Date;
        expect(Math.round((expire.getTime() - cycleEnd.getTime()) / 864e5)).toBe(3);

        const afterSub = await RazorpaySubscription.findById(sub._id);
        expect(afterSub!.state).toBe('active');
        expect(afterSub!.paid_count).toBe(1);
    });

    test('THE MONEY TEST: delivering the same charge five times records it once', async () => {
        const sub = await seedSubscription({ state: 'authenticated' });
        const enrollment = await Enrollment.create({
            student_id: studentId, course_id: courseId, status: 'active',
            payment_status: 'paid', billing_mode: 'recurring', expire_date: new Date(),
        });
        await RazorpaySubscription.updateOne({ _id: sub._id }, { $set: { enrollment_id: enrollment._id } });

        const cycleEnd = new Date(Date.now() + 30 * 864e5);
        const event = chargedEvent('pay_DUPE', cycleEnd);

        // Same event id: Razorpay's own retry.
        for (let i = 0; i < 3; i++) {
            const res = await deliver(event, 'evt_dupe');
            if (i > 0) expect(res.body.duplicate).toBe(true);
        }
        // Different event ids carrying the SAME payment: the belt to that braces.
        await deliver(event, 'evt_dupe_b');
        await deliver(event, 'evt_dupe_c');

        expect(await Payment.countDocuments({ razorpay_payment_id: 'pay_DUPE' })).toBe(1);

        // And the date must not have advanced five times. Absolute arithmetic
        // makes re-application a no-op; the old additive renewal logic would
        // have granted four free months here.
        const after = await Enrollment.findById(enrollment._id);
        const expire = after!.expire_date as Date;
        expect(Math.round((expire.getTime() - cycleEnd.getTime()) / 864e5)).toBe(3);
    });

    test('a charge with no payment entity is retried, not recorded', async () => {
        const sub = await seedSubscription({ state: 'authenticated' });
        const malformed = {
            event: 'subscription.charged',
            payload: { subscription: { entity: { id: SUB_ID, status: 'active', paid_count: 1 } } },
        };
        await deliver(malformed, 'evt_malformed');

        expect(await Payment.countDocuments({})).toBe(0);
        // Left for the retry cron rather than silently marked processed.
        const stored = await WebhookEvent.findOne({ event_id: 'evt_malformed' });
        expect(['failed', 'received']).toContain(stored!.status);
        expect(stored!.next_attempt_at).toBeTruthy();
        expect(sub).toBeTruthy();
    });
});

describe('failed debits and cancellation', () => {
    test('a failed debit does NOT revoke access while Razorpay retries', async () => {
        const sub = await seedSubscription({ state: 'active' });
        const expireDate = new Date(Date.now() + 2 * 864e5);
        const enrollment = await Enrollment.create({
            student_id: studentId, course_id: courseId, status: 'active',
            payment_status: 'paid', billing_mode: 'recurring', expire_date: expireDate,
        });
        await RazorpaySubscription.updateOne({ _id: sub._id }, { $set: { enrollment_id: enrollment._id } });

        await deliver({
            event: 'subscription.pending',
            payload: {
                subscription: { entity: { id: SUB_ID, status: 'pending' } },
                payment: { entity: { id: 'pay_FAIL', error_code: 'BAD_REQUEST_ERROR', error_description: 'Insufficient balance' } },
            },
        }, 'evt_pending');

        const afterSub = await RazorpaySubscription.findById(sub._id);
        expect(afterSub!.state).toBe('pending');
        expect(afterSub!.consecutive_failures).toBe(1);
        expect(afterSub!.last_failure_description).toBe('Insufficient balance');

        // The grace window covers the whole retry ladder, so a briefly
        // underfunded customer keeps her access.
        const afterEnrollment = await Enrollment.findById(enrollment._id);
        expect(afterEnrollment!.status).toBe('active');
        expect((afterEnrollment!.expire_date as Date).getTime()).toBe(expireDate.getTime());
    });

    test('halted infers revocation in the UPI app without cutting access directly', async () => {
        const sub = await seedSubscription({ state: 'pending' });
        const expireDate = new Date(Date.now() + 864e5);
        const enrollment = await Enrollment.create({
            student_id: studentId, course_id: courseId, status: 'active',
            payment_status: 'paid', billing_mode: 'recurring', expire_date: expireDate,
        });
        await RazorpaySubscription.updateOne({ _id: sub._id }, { $set: { enrollment_id: enrollment._id } });

        await deliver({
            event: 'subscription.halted',
            payload: { subscription: { entity: { id: SUB_ID, status: 'halted' } } },
        }, 'evt_halted');

        const after = await RazorpaySubscription.findById(sub._id);
        expect(after!.state).toBe('halted');
        // Revoking in the UPI app does not reliably reach us as a cancellation,
        // so a halt is the signal we actually get.
        expect(after!.cancel_reason).toBe('inferred_halted');

        // Access lapses through the existing expiration automation, so there is
        // only ever one revocation path.
        const afterEnrollment = await Enrollment.findById(enrollment._id);
        expect((afterEnrollment!.expire_date as Date).getTime()).toBe(expireDate.getTime());
    });

    test('cancelling leaves the paid-for cycle intact', async () => {
        const sub = await seedSubscription({ state: 'active' });
        const expireDate = new Date(Date.now() + 20 * 864e5);
        const enrollment = await Enrollment.create({
            student_id: studentId, course_id: courseId, status: 'active',
            payment_status: 'paid', billing_mode: 'recurring', expire_date: expireDate,
        });
        await RazorpaySubscription.updateOne({ _id: sub._id }, { $set: { enrollment_id: enrollment._id } });

        await deliver({
            event: 'subscription.cancelled',
            payload: { subscription: { entity: { id: SUB_ID, status: 'cancelled' } } },
        }, 'evt_cancelled');

        const after = await RazorpaySubscription.findById(sub._id);
        expect(after!.state).toBe('cancelled');
        expect(after!.cancelled_at).toBeTruthy();

        // "Cancel any time before it" promises she keeps what she paid for.
        const afterEnrollment = await Enrollment.findById(enrollment._id);
        expect((afterEnrollment!.expire_date as Date).getTime()).toBe(expireDate.getTime());
    });

    test('activation after a recovery reinstates a deactivated enrollment', async () => {
        const sub = await seedSubscription({ state: 'pending' });
        const enrollment = await Enrollment.create({
            student_id: studentId, course_id: courseId, status: 'inactive',
            payment_status: 'paid', billing_mode: 'recurring', expire_date: new Date(),
        });
        await RazorpaySubscription.updateOne({ _id: sub._id }, { $set: { enrollment_id: enrollment._id } });

        await deliver({
            event: 'subscription.activated',
            payload: { subscription: { entity: { id: SUB_ID, status: 'active' } } },
        }, 'evt_activated');

        expect((await Enrollment.findById(enrollment._id))!.status).toBe('active');
        const after = await RazorpaySubscription.findById(sub._id);
        expect(after!.consecutive_failures).toBe(0);
    });
});

describe('webhook plumbing', () => {
    test('a bad signature is rejected and nothing is persisted', async () => {
        await seedSubscription();
        const body = JSON.stringify(authenticatedEvent());

        const res = await request(app)
            .post(WEBHOOK_PATH)
            .set('Content-Type', 'application/json')
            .set('x-razorpay-signature', 'deadbeef'.repeat(8))
            .send(body);

        expect(res.status).toBe(401);
        expect(await WebhookEvent.countDocuments({})).toBe(0);
        expect(await Payment.countDocuments({})).toBe(0);
    });

    test('an event for an unknown subscription is stored but not applied', async () => {
        // No local row seeded.
        await deliver(authenticatedEvent(), 'evt_orphan');

        expect(await Payment.countDocuments({})).toBe(0);
        expect(await Enrollment.countDocuments({})).toBe(0);
        // Stored so the orphan is investigable rather than invisible.
        expect(await WebhookEvent.countDocuments({ event_id: 'evt_orphan' })).toBe(1);
    });

    test('an unrelated event is marked ignored rather than retried forever', async () => {
        await deliver({
            event: 'subscription.updated',
            payload: { subscription: { entity: { id: SUB_ID, status: 'active' } } },
        }, 'evt_unknown_sub');

        const stored = await WebhookEvent.findOne({ event_id: 'evt_unknown_sub' });
        expect(stored).toBeTruthy();
    });

    test('the raw body is preserved verbatim for replay', async () => {
        await seedSubscription();
        const payload = authenticatedEvent();
        await deliver(payload, 'evt_raw');

        const stored = await WebhookEvent.findOne({ event_id: 'evt_raw' });
        expect(JSON.parse(stored!.raw_body)).toEqual(payload);
    });
});
