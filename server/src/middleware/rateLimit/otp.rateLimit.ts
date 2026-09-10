import rateLimit, { ipKeyGenerator } from "express-rate-limit";
import logger from "@/utils/logger";

/**
 * Rate limits for the credential-free auth surface.
 *
 * Why this exists: for funnel accounts a WhatsApp OTP is the ONLY way in. A
 * 6-digit code with a 10-minute life, no attempt cap and no throttle is roughly
 * 10^6 guesses — trivially scriptable. These limiters cap the request rate;
 * `otp_attempts` / `otp_locked_until` on the profile cap the per-account guess
 * budget. Both are needed: an IP limit alone does not stop a distributed
 * guesser, and an account lock alone still lets someone spray many accounts.
 *
 * STORE NOTE: this uses the default in-memory store, which is correct today
 * because ecosystem.config.cjs runs the api role at `instances: 1`. If that ever
 * scales out, each instance would enforce its own share of the limit (a limit of
 * 5 across 4 instances behaves like 20). There is no Redis in this stack, so the
 * fix at that point is a small Mongo-backed store with a TTL index — not adding
 * Redis for this alone.
 */

/**
 * The caller's IP, collapsed to a rate-limitable unit.
 *
 * NEVER use req.ip raw in a key. A single IPv6 user is usually handed a whole
 * /64 block, so a raw address gives them a fresh bucket per address and the
 * limit is trivially bypassed. ipKeyGenerator normalises IPv6 to its subnet
 * while leaving IPv4 alone.
 */
const ipKey = (req: any): string => `ip:${ipKeyGenerator(req.ip ?? "")}`;

/** Prefer the account being targeted over the caller's IP, when we know it. */
const phoneOrIp = (req: any): string => {
    const raw = req?.body?.phone ?? req?.body?.email ?? "";
    const digits = String(raw).replace(/\D/g, "");
    if (digits.length >= 10) return `phone:${digits.slice(-10)}`;
    if (raw) return `id:${String(raw).toLowerCase().slice(0, 80)}`;
    return ipKey(req);
};

/**
 * Limiters are disabled under the test runner.
 *
 * The suites drive many requests through ONE in-process app, so a shared
 * per-IP counter makes unrelated tests fail each other in whatever order they
 * happen to run. The limiters themselves are covered by a dedicated test that
 * builds its own app (otpRateLimit.integration.test.ts), so nothing is lost.
 */
const skipInTests = () => process.env.NODE_ENV === "test" || process.env.VITEST === "true";

const onLimit = (label: string) => (req: any, res: any) => {
    logger.error(`Rate limit hit on ${label} from ${req.ip}`);
    return res.status(429).json({
        status: 429,
        message: "Too many attempts. Please wait a few minutes and try again.",
        error: []
    });
};

/** Sending an OTP: per targeted account, so one number cannot be spammed. */
export const otpSendLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 5,
    keyGenerator: phoneOrIp,
    standardHeaders: true,
    legacyHeaders: false,
    skip: skipInTests,
    handler: onLimit("otp-send")
});

/**
 * Verifying an OTP. Keyed on IP rather than the account, because the attack
 * being throttled is one machine guessing — an account-keyed limit would let an
 * attacker reset their own budget by switching target.
 */
export const otpVerifyLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    keyGenerator: ipKey,
    standardHeaders: true,
    legacyHeaders: false,
    skip: skipInTests,
    handler: onLimit("otp-verify")
});

/**
 * Funnel registration. Looser than the OTP limits — this is a conversion path
 * and a shared office or mobile carrier NAT can legitimately produce several
 * signups from one address — but still bounded, since it creates accounts.
 */
export const funnelRegisterLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 20,
    keyGenerator: ipKey,
    standardHeaders: true,
    legacyHeaders: false,
    skip: skipInTests,
    handler: onLimit("funnel-register")
});

/** Password reset requests, which mint a single-use reset token. */
export const passwordResetLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 5,
    keyGenerator: phoneOrIp,
    standardHeaders: true,
    legacyHeaders: false,
    skip: skipInTests,
    handler: onLimit("password-reset")
});
