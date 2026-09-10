import { Router } from "express";
import { otpSendLimiter, otpVerifyLimiter, passwordResetLimiter } from "@/middleware/rateLimit/otp.rateLimit";
import authenticate from "@/middleware/auth/auth.middleware";
import commonController from "@/controller/common.controller";
import nextTokenMiddlewareForUsers from "@/middleware/NextToken/nextTokenForUsers.middleware";
import Profile from "@/models/Profile/profile.model";
import logger from "@/utils/logger";

const router = Router();

// ---------------------------------------------------------------------------
// TEST-ONLY: returns the latest OTP for an email so automated E2E tests can
// complete the signup / login-OTP flows headlessly (the OTP is normally only
// delivered over WhatsApp). Hard-gated by ENABLE_TEST_OTP=true and therefore
// 404s in production, where the flag is never set.
// ---------------------------------------------------------------------------
router.get('/test-otp', async (req, res) => {
    if (process.env.ENABLE_TEST_OTP !== 'true' || process.env.NODE_ENV === 'production') {
        return res.status(404).json({ status: 404, message: 'Not found' });
    }
    logger.error(`test-otp backdoor used for ${String(req.query.email || '')} — this must never happen in production`);
    const email = String(req.query.email || '').trim().toLowerCase();
    if (!email) {
        return res.status(400).json({ status: 400, message: 'email query param is required' });
    }
    try {
        const profile = await Profile.findOne({ email }).select('otp otp_expiry');
        return res.status(200).json({
            status: 200,
            message: 'ok',
            data: { otp: profile?.otp ?? null, otp_expiry: profile?.otp_expiry ?? null },
        });
    } catch (err: any) {
        logger.error(`test-otp lookup failed: ${err?.message || err}`);
        return res.status(500).json({ status: 500, message: 'lookup failed' });
    }
});

router.post('/login', commonController.loginUser)

router.post('/forgot-password', otpSendLimiter, commonController.forgotPassword)

router.post('/verify-forgot-password-otp', otpVerifyLimiter, commonController.verifyForgotPasswordOtp)

router.post('/reset-password', passwordResetLimiter, commonController.resetPassword)

router.get('/get-all-users', authenticate, nextTokenMiddlewareForUsers, commonController.getAllUsers);

export default router;