import { test, expect } from '@playwright/test';
import crypto from 'node:crypto';
import { CREDENTIALS } from './helpers';

/**
 * Course purchase flow — API-driven (no flaky Razorpay modal automation).
 *
 * Exercises the real money pipeline: login -> create enrollment -> create
 * Razorpay order -> verify payment (with a signature computed exactly as
 * Razorpay's callback would, using the TEST secret) -> assert the enrollment is
 * active + paid. Uses Razorpay TEST keys, so no real money moves.
 *
 * Runs only against a configured test env (never blindly in CI):
 *   E2E_FULL=1
 *   E2E_BASE_URL                 -> a TEST instance (Razorpay test keys on it)
 *   E2E_TEST_COURSE_ID           -> the hidden test course (seed-e2e-test-course.ts)
 *   E2E_PRICING_PLAN_ID          -> its pricing plan
 *   E2E_RAZORPAY_KEY_SECRET (or RAZORPAY_KEY_SECRET) -> test secret to sign with
 */
const SECRET = process.env.E2E_RAZORPAY_KEY_SECRET || process.env.RAZORPAY_KEY_SECRET || '';
const COURSE_ID = process.env.E2E_TEST_COURSE_ID || '';
const PLAN_ID = process.env.E2E_PRICING_PLAN_ID || '';
const AMOUNT = Number(process.env.E2E_TEST_AMOUNT || '1');

const ENABLED = process.env.E2E_FULL === '1' && !!COURSE_ID && !!PLAN_ID && !!SECRET;

// API-only flow — run once (not per device project) to avoid duplicate purchases.
test.describe('Course purchase (API-driven, Razorpay test mode)', () => {
    test.skip(!ENABLED, 'Set E2E_FULL=1 + E2E_TEST_COURSE_ID + E2E_PRICING_PLAN_ID + RAZORPAY test secret to run.');
    test.describe.configure({ retries: 0 });

    test('purchase verifies and results in an active, paid enrollment @full', async ({ request }, testInfo) => {
        // API-only flow — run once (on the desktop project), not per device.
        test.skip(testInfo.project.name !== 'desktop-chrome', 'API-only purchase flow runs once.');

        // 1) Login → token + userId.
        const loginRes = await request.post('/api/common/login', {
            data: { email: CREDENTIALS.email, password: CREDENTIALS.password },
        });
        expect(loginRes.ok(), 'login should succeed').toBeTruthy();
        const login = (await loginRes.json()).data;
        const token: string = login.accessToken;
        const userId: string = login.userId || login.id;
        const auth = { Authorization: `Bearer ${token}` };
        expect(token && userId, 'login should return token + userId').toBeTruthy();

        // 2) Create the (pending) enrollment — or reuse it if already enrolled (409).
        let enrollmentId: string | undefined;
        const enrRes = await request.post('/api/enrollment/create', {
            headers: auth,
            data: { courseId: COURSE_ID, pricingPlanId: PLAN_ID },
        });
        if (enrRes.ok()) {
            const data = (await enrRes.json()).data;
            enrollmentId = data?._id || data?.id || data?.enrollment?._id;
        } else if (enrRes.status() === 409) {
            const existing = await request.get(`/api/enrollment/student/course/${COURSE_ID}`, { headers: auth });
            const data = (await existing.json()).data;
            enrollmentId = Array.isArray(data) ? data[0]?._id : (data?._id || data?.enrollment?._id);
        } else {
            throw new Error(`enrollment/create failed: ${enrRes.status()} ${await enrRes.text()}`);
        }
        expect(enrollmentId, 'should have an enrollment id').toBeTruthy();

        // 3) Create the Razorpay order (real server code path).
        const orderRes = await request.post('/api/payments/razorpay/order', {
            headers: auth,
            data: {
                enrollment_id: enrollmentId,
                student_id: userId,
                user_id: userId,
                amount: AMOUNT,
                course_id: COURSE_ID,
                pricing_plan_id: PLAN_ID,
            },
        });
        expect(orderRes.ok(), `order should be created: ${await orderRes.text()}`).toBeTruthy();
        const order = (await orderRes.json()).data;
        const orderId: string = order.orderId;
        expect(orderId, 'order should return an orderId').toBeTruthy();

        // 4) Sign exactly as Razorpay's checkout callback would: HMAC(order_id|payment_id).
        const paymentId = `pay_e2e_${orderId.slice(-8)}`;
        const signature = crypto.createHmac('sha256', SECRET).update(`${orderId}|${paymentId}`).digest('hex');

        // 5) Verify → this is the real signature-verification + capture path.
        const verifyRes = await request.post('/api/payments/razorpay/verify', {
            headers: auth,
            data: {
                razorpay_order_id: orderId,
                razorpay_payment_id: paymentId,
                razorpay_signature: signature,
                user_id: userId,
            },
        });
        expect(verifyRes.ok(), `verify should succeed: ${await verifyRes.text()}`).toBeTruthy();
        const verify = await verifyRes.json();
        const result0 = verify.data?.[0];
        expect(result0?.verified, 'payment should verify true').toBe(true);

        // 6) The student should now have an active, paid enrollment for the course.
        const myRes = await request.get(`/api/enrollment/student/course/${COURSE_ID}`, { headers: auth });
        expect(myRes.ok()).toBeTruthy();
        const enr = (await myRes.json()).data;
        const record = Array.isArray(enr) ? enr.find((e: any) => e.course_id === COURSE_ID || e.course_id?._id === COURSE_ID) || enr[0] : enr;
        expect(record?.status, 'enrollment should be active').toBe('active');
        expect(record?.payment_status, 'enrollment should be paid').toBe('paid');
    });
});
