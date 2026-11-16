import FunnelRegisterRepository, { FunnelRegisterInput, RequestMeta } from "@/repository/Users/funnelRegister.repository";
import StudentRepository from "@/repository/Users/student.repository";
import logger from "@/utils/logger";
import serviceResponse from "@/utils/serviceResponse";
import { AuthTokens } from "@/utils/tokens";
import { DEFAULT_FUNNEL_COUNTRY_CODE, isValidFunnelPhone } from "./funnelCountryCodes";
import { trackFunnelSignup } from "@/services/Tracking/funnelConversions";

/**
 * Registration from a marketing funnel.
 *
 * The one security decision worth reading before changing anything here:
 *
 * Issuing a 30-day session in exchange for a phone number alone means that
 * typing a stranger's number would hand you that stranger's account — their
 * enrolments, payment history and personal profile. So:
 *
 *   brand-new phone   -> create + log in immediately, no OTP. There is no
 *                        account to take over, and the only content is what the
 *                        visitor themselves just typed. Frictionless, which is
 *                        the whole point of the funnel.
 *   phone we know     -> NEVER issue a session. Return existingAccount: she is
 *                        told to log in to the app and buy there. The one
 *                        exception is the same visit — already logged in as the
 *                        funnel account this funnel created for her just now.
 */

/** A funnel account this young, already in the session, is the same visit re-submitting. */
const SAME_VISIT_MS = 24 * 60 * 60 * 1000;
class FunnelRegisterService {
    private repository: FunnelRegisterRepository;
    private studentRepository: StudentRepository;

    constructor(repository: FunnelRegisterRepository, studentRepository: StudentRepository) {
        this.repository = repository;
        this.studentRepository = studentRepository;
    }

    registerFromFunnelService = async (input: FunnelRegisterInput, meta: RequestMeta, sessionUserId?: string | null) => {
        // Manual guards, matching the house style (no zod/joi on the server).
        const name = (input?.name ?? "").trim();
        if (name.length < 2) {
            return new serviceResponse<null>(false, 400, "Please enter your name", null);
        }
        const rawPhone = (input?.phone ?? "").replace(/\D/g, "");
        const countryCode = (input?.country_code ?? "").replace(/\D/g, "");
        // The client sends `phone` as country_code + national digits already
        // concatenated (see useFunnelRegistration.ts), so the national number
        // is whatever is left after stripping that many leading characters. A
        // missing country_code (an older client, or a direct API call) falls
        // back to the original India-only heuristic rather than rejecting.
        const national = countryCode && rawPhone.length > countryCode.length
            ? rawPhone.slice(countryCode.length)
            : rawPhone.slice(-10);
        if (!isValidFunnelPhone(countryCode || DEFAULT_FUNNEL_COUNTRY_CODE, national)) {
            return new serviceResponse<null>(false, 400, "Enter a valid WhatsApp number", null);
        }

        // With a dial code, the same rules as signup: a code-less old number is the
        // same account for +91, a claim (log in, prove the new number) when never
        // verified, and someone else when it was verified on +91.
        const existingProfile: any = countryCode
            ? (await this.studentRepository.findSignupMatch(countryCode, national)).profile
            : (await this.studentRepository.findByPhone(input.phone))?.data;

        if (existingProfile) {
            const profile: any = existingProfile;
            const profileId = String(profile._id);
            // Answers are still recorded against the existing profile, so nothing she typed is lost.
            const lead = await this.repository.recordLead(profileId, input, meta, false);
            if (lead?.data?._id) void trackFunnelSignup(lead.data._id, { clientIp: meta.clientIp, userAgent: meta.userAgent });
            const context = await this.repository.getExistingAccountContext(profileId, input.funnel_id, input.funnel_slug);

            const sameVisit = sessionUserId === profileId
                && context.signupSource === "funnel"
                && !!context.createdAt
                && Date.now() - new Date(context.createdAt).getTime() < SAME_VISIT_MS;
            if (sameVisit) {
                logger.info(`funnel-register: same visit re-submitting (profile ${profileId})`);
                return this.sessionFor(profile, lead?.data?._id ?? null, false, 200);
            }

            logger.info(`funnel-register: known phone, sent to log in (profile ${profileId}, enrolled: ${context.alreadyEnrolled})`);
            // 200, not 409: a branch rather than an error, and the error envelope
            // has no data slot. A 401 would be worse — the client's global
            // interceptor inspects 401s and could force a spurious logout.
            return new serviceResponse<Record<string, unknown>>(
                true, 200,
                context.alreadyEnrolled
                    ? "You already have this program. Log in to your account to join your classes."
                    : "You already have an account. Log in to your account and purchase inside the app.",
                {
                    existingAccount: true,
                    alreadyEnrolled: context.alreadyEnrolled,
                    courseId: context.courseId,
                    requiresOtp: false,
                    isNewUser: false,
                    leadId: lead?.data?._id ?? null
                }
            );
        }

        const created = await this.repository.createFunnelStudent(input);
        if (!created.success || !created.data) return created;

        const profile: any = created.data;
        const lead = await this.repository.recordLead(String(profile._id), input, meta, true);
        if (lead?.data?._id) void trackFunnelSignup(lead.data._id, { clientIp: meta.clientIp, userAgent: meta.userAgent });
        logger.info(`funnel-register: new passwordless student ${profile._id}`);
        return this.sessionFor(profile, lead?.data?._id ?? null, true, 201);
    };

    /** Field-for-field the same shape verifyLoginOtp returns, so the client reuses its session helper. */
    private sessionFor = (profile: any, leadId: unknown, isNewUser: boolean, status: number) => {
        const accessToken = new AuthTokens({
            userId: String(profile._id),
            email: profile.email
        }).generateAccessToken();

        if (!accessToken) {
            logger.error("funnel-register: access token could not be generated");
            return new serviceResponse<null>(false, 401, "Token could not be generated", null);
        }

        return new serviceResponse<Record<string, unknown>>(true, status, "Registered", {
            accessToken,
            first_name: profile.first_name,
            last_name: profile.last_name ?? "",
            email: profile.email,
            role: profile.role,
            userId: String(profile._id),
            phone: profile.phone,
            isNewUser,
            requiresOtp: false,
            leadId
        });
    };

    /**
     * Post-purchase WhatsApp verification, offered on the thank-you screen.
     *
     * The number is validated the same way registration validates it, so a
     * customer cannot change to a number the funnel would have refused at
     * sign-up.
     */
    startPhoneVerificationService = async (userId: string, phone: string, countryCode?: string) => {
        const rawPhone = (phone ?? "").replace(/\D/g, "");
        const cc = (countryCode ?? "").replace(/\D/g, "");
        const national = cc && rawPhone.length > cc.length ? rawPhone.slice(cc.length) : rawPhone.slice(-10);
        if (!isValidFunnelPhone(cc || DEFAULT_FUNNEL_COUNTRY_CODE, national)) {
            return new serviceResponse<null>(false, 400, "Enter a valid WhatsApp number", null);
        }
        return await this.repository.startPhoneVerification(userId, rawPhone);
    };

    confirmPhoneVerificationService = async (userId: string, otp: string) => {
        if (!/^\d{4,8}$/.test(String(otp ?? ""))) {
            return new serviceResponse<null>(false, 400, "Enter the code we sent you", null);
        }
        return await this.repository.confirmPhoneVerification(userId, String(otp));
    };

    updateFunnelProfileService = async (
        userId: string,
        patch: { address?: string; city?: string; pincode?: string; medical_conditions?: string; email?: string }
    ) => {
        const result = await this.repository.updateFunnelProfile(userId, patch);
        if (!result.success || !result.data) return result;

        const { profile, emailChanged } = result.data as { profile: any; emailChanged: boolean };

        // Almost every repository in this codebase looks a user up by EMAIL, and
        // so does the JWT payload. Replacing a placeholder email therefore
        // invalidates every existing token for that account — and it 404s rather
        // than 401s, so the client's session-expiry interceptor would not even
        // notice. Re-mint here so the change is atomic from the caller's view.
        if (!emailChanged) {
            return new serviceResponse<Record<string, unknown>>(true, 200, "Details saved", { profile });
        }

        const accessToken = new AuthTokens({
            userId: String(profile._id),
            email: profile.email
        }).generateAccessToken();

        return new serviceResponse<Record<string, unknown>>(true, 200, "Details saved", {
            profile,
            accessToken,
            email: profile.email
        });
    };
}

export default FunnelRegisterService;
