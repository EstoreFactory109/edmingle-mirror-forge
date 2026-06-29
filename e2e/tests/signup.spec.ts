import { test, expect } from '@playwright/test';

/**
 * Signup flow — phone + OTP, driven headlessly via the test-only OTP endpoint.
 *
 * The OTP is normally delivered over WhatsApp; in test the server stores it on
 * the profile (BEFORE the send) and exposes it via GET /api/common/test-otp,
 * which is enabled only when the server has ENABLE_TEST_OTP=true (inert in
 * production). So signup works in CI even with no live WhatsApp / MSG91.
 *
 * Signup now collects only the essentials — first name, last name, email,
 * WhatsApp number, password. Pregnancy stage and the other details are no
 * longer required at signup; the student completes them from their profile
 * page afterwards. So this test deliberately sends NO pregnancy_stage, which
 * also guards against the server re-introducing that requirement.
 *
 * Runs only in full mode (creates a user). Each run uses a unique email/phone.
 *   E2E_FULL=1
 *   E2E_BASE_URL                 -> a TEST instance with ENABLE_TEST_OTP=true
 */
const ENABLED = process.env.E2E_FULL === '1';

test.describe('Signup (phone + OTP)', () => {
    test.skip(!ENABLED, 'Set E2E_FULL=1 against a test server with ENABLE_TEST_OTP=true to run.');

    test('new user signs up (essentials only), retrieves OTP, and verifies @full', async ({ request }, testInfo) => {
        // API-only flow — run once (not per device project).
        test.skip(testInfo.project.name !== 'desktop-chrome', 'API-only signup flow runs once.');

        // Unique identity per run so re-runs never collide.
        const ts = Date.now();
        const email = `e2e_signup_${ts}@example.com`;
        const phone = `9${String(ts).slice(-9)}`; // 10 digits

        // 1) Sign up with ONLY the fields the new signup form sends — no
        // pregnancy_stage. NOTE: when no live WhatsApp is configured the create
        // call returns non-200 (OTP "send" failed), but the profile + OTP are
        // already persisted — which is exactly what the verify step needs. So we
        // don't hard-assert the status here; the OTP retrieval below is the real
        // proof that the account (with no pregnancy_stage) was created.
        await request.post('/api/student/create-student', {
            data: {
                first_name: 'E2E',
                last_name: 'Signup',
                email,
                phone,
                role: 'student',
                password: 'Test@12345', // >= 8 chars, matching the schema rule
            },
        });

        // 2) Retrieve the stored OTP via the test-only endpoint. A non-empty OTP
        // proves the profile was created WITHOUT pregnancy_stage (otherwise the
        // create would have failed validation before persisting anything).
        const otpRes = await request.get(`/api/common/test-otp?email=${encodeURIComponent(email)}`);
        expect(otpRes.ok(), 'test-otp endpoint should respond (ENABLE_TEST_OTP=true?)').toBeTruthy();
        const otp = (await otpRes.json()).data?.otp;
        expect(otp, 'signup should have generated + stored an OTP').toBeTruthy();

        // 3) Verify the phone -> account becomes verified and a token is issued.
        const verifyRes = await request.post('/api/student/verify-phone-number', {
            data: { email, phone, otp },
        });
        expect(verifyRes.ok(), `verify should succeed: ${await verifyRes.text()}`).toBeTruthy();
        const data = (await verifyRes.json()).data;
        expect(data?.accessToken, 'verify should issue an access token').toBeTruthy();
        expect(data?.email?.toLowerCase()).toBe(email);
    });

    test('rejects a password shorter than 8 characters @full', async ({ request }, testInfo) => {
        // API-only flow — run once (not per device project).
        test.skip(testInfo.project.name !== 'desktop-chrome', 'API-only signup flow runs once.');

        // The signup form enforces minLength=8 and the schema requires >= 8.
        // The server should reject a short password BEFORE creating anything,
        // so no user is created and no OTP is sent.
        const ts = Date.now();
        const email = `e2e_shortpw_${ts}@example.com`;
        const phone = `8${String(ts).slice(-9)}`; // 10 digits, distinct prefix

        const res = await request.post('/api/student/create-student', {
            data: {
                first_name: 'E2E',
                last_name: 'ShortPw',
                email,
                phone,
                role: 'student',
                password: 'Test@12', // 7 chars — below the minimum
            },
        });

        expect(res.status(), 'short password should be rejected with 400').toBe(400);
    });
});
