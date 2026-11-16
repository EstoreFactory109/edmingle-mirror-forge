import crypto from "crypto";
import { isValidObjectId } from "mongoose";
import Profile from "@/models/Profile/profile.model";
import FunnelLead from "@/models/Funnel/funnelLead.model";
import Funnel from "@/models/Funnel/funnel.model";
import Enrollment from "@/models/EnrollmentAndStudentManagement/enrollments.model";
import { isEnrollmentExpired } from "@/utils/enrollmentExpiration";
import logger from "@/utils/logger";
import serviceResponse from "@/utils/serviceResponse";
import { env } from "@/config/configurations";
import sendMsg91Otp, { normalizeMobile, sendMsg91WaTemplate } from "@/services/Msg91/sendMsg91Otp.service";
import { sendTodayClassLink } from "@/services/Funnel/funnelTodayClass.service";
import { IFunnelLead, IUser } from "@/Types/Models.Types";

/**
 * Passwordless account creation from a marketing funnel.
 *
 * Kept out of student.repository.ts, which is already ~900 lines, and so that
 * the derivations below are unit-testable in isolation — they decide what ends
 * up on a real person's clinical-ish profile fields, so they deserve tests.
 */

/**
 * Quiz answers, keyed by QUESTION ID as the funnel defines them.
 *
 * The seeded question ids are `week`, `first_baby`, `concern`, `restriction`,
 * `partner`, `profession`. The shorter aliases are accepted too because the
 * ids are admin-editable data — reading only one spelling meant the
 * restriction answer silently stopped seeding medical_conditions.
 */
export interface FunnelRegisterAnswers {
    week?: number;
    /** "YYYY-MM-DD" from the quiz's date input, when the visitor supplied one. */
    due_date?: string;
    first_baby?: string;
    /** Alias for first_baby. */
    first?: string;
    concern?: string;
    restriction?: string;
    /** Alias for restriction. */
    restrict?: string;
    partner?: string;
    profession?: string;
    [key: string]: unknown;
}

/** Reads whichever spelling of an answer key is present. */
export function answerFor(answers: FunnelRegisterAnswers, ...keys: string[]): string | undefined {
    for (const key of keys) {
        const value = answers?.[key];
        if (value !== undefined && value !== null && value !== '') return String(value);
    }
    return undefined;
}

export interface FunnelRegisterInput {
    name: string;
    /** country_code + national digits, already concatenated, digits only. */
    phone: string;
    /** Dial code with no "+", e.g. "91". Used only for length validation. */
    country_code?: string;
    funnel_slug?: string;
    funnel_id?: string | null;
    answers?: FunnelRegisterAnswers;
    utm?: Record<string, string>;
    referrer?: string;
    /** Ad-click ids and Meta's `_fbp`/`_fbc` cookies, read in the browser. */
    attribution?: { gclid?: string; fbclid?: string; fbp?: string; fbc?: string };
}

const clip = (value: unknown, max: number): string =>
    typeof value === "string" ? value.trim().slice(0, max) : "";

export interface RequestMeta {
    ip?: string;
    userAgent?: string;
    /** The visitor's own address from behind nginx, for conversion matching only. */
    clientIp?: string | null;
}

/**
 * Synthetic email for a phone-only account.
 *
 * Three properties, each load-bearing:
 *
 *   - `.invalid` is RFC 2606 reserved, so no message can ever accidentally
 *     reach a real mailbox.
 *   - The phone prefix lets support find the account from a WhatsApp message.
 *   - The random suffix makes the address NON-DERIVABLE. This is not cosmetic:
 *     while `POST /common/reset-password` accepts an email with no proof of OTP,
 *     a predictable address would turn "knows her phone number" into a one-request
 *     account takeover. That endpoint is fixed separately; this is defence in
 *     depth, and both are needed.
 */
export function buildPlaceholderEmail(normalizedPhone: string): string {
    const suffix = crypto.randomBytes(4).toString("hex");
    return `${normalizedPhone}.${suffix}@${env.funnelPlaceholderEmailDomain}`;
}

/**
 * Turns a "YYYY-MM-DD" due date into a week number, mirroring the client's own
 * computeWeekFromDueDate exactly so the two never disagree. Clamped to [4, 42]
 * for the same reason the quiz is: the rest of the funnel (week-one, the
 * module bands) is built for that range.
 */
function weekFromDueDate(dueDateStr?: string): number | null {
    if (!dueDateStr) return null;
    const due = new Date(`${dueDateStr}T00:00:00`);
    if (Number.isNaN(due.getTime())) return null;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const daysUntilDue = Math.round((due.getTime() - today.getTime()) / 86400000);
    const week = Math.round(40 - daysUntilDue / 7);
    return Math.max(4, Math.min(42, week));
}

/**
 * Pregnancy details implied by the quiz's name/due-date question.
 *
 * These are derived rather than asked as separate questions, because asking
 * "are you pregnant?" right after "when is your baby due?" costs a step and
 * insults the visitor. `trimester` in particular MUST be derived: the Profile
 * schema makes it required whenever pregnancy_stage is 'Pregnant', so omitting
 * it would make the create() throw.
 *
 * The visitor's own due date is authoritative when she gave one — it is a real
 * fact, not a guess, and `week` is recomputed from it here rather than trusted
 * from the client, so a stale or tampered `week` field cannot disagree with the
 * date that drives it. Only when no due date is present (an older client, or a
 * funnel whose question set was edited to drop it) does this fall back to
 * estimating a due date from a self-reported week, using the same `40 - week`
 * arithmetic the funnel itself displays.
 */
export function deriveFromWeek(week?: number, dueDateStr?: string): Partial<IUser> {
    const computedWeek = weekFromDueDate(dueDateStr);
    const effectiveWeek = computedWeek ?? week;
    if (!effectiveWeek || !Number.isFinite(effectiveWeek) || effectiveWeek < 1 || effectiveWeek > 45) return {};

    const trimester = effectiveWeek <= 13 ? "1st" : effectiveWeek <= 27 ? "2nd" : "3rd";
    const dueDate = computedWeek !== null
        ? new Date(`${dueDateStr}T00:00:00`)
        : new Date(Date.now() + Math.max(40 - effectiveWeek, 0) * 7 * 864e5);

    return {
        pregnancy_stage: "Pregnant",
        trimester,
        current_pregnancy_week: effectiveWeek,
        due_date: dueDate
    } as Partial<IUser>;
}

/**
 * Seeds `medical_conditions` from the exercise-restriction answer.
 *
 * Deliberately NOT used for the "what's bothering you" answer: "anxiety about
 * delivery" is not a medical condition, and writing it into a field that gets
 * read clinically would corrupt it. Only the doctor-restriction answer belongs
 * here, and it is phrased so its provenance is obvious to whoever reads it.
 */
export function seedMedicalConditions(restrict?: string): Partial<IUser> {
    if (restrict === "Yes, some restrictions" || restrict === "some") {
        return { medical_conditions: "Doctor has restricted exercise (from intake quiz)" } as Partial<IUser>;
    }
    if (restrict === "Not sure" || restrict === "unsure") {
        return { medical_conditions: "Unsure whether doctor has restricted exercise (from intake quiz)" } as Partial<IUser>;
    }
    return {};
}

/** Splits a single typed name into first/last, tolerating one-word names. */
export function splitName(raw: string): { first_name: string; last_name?: string } {
    const parts = (raw || "").trim().split(/\s+/).filter(Boolean);
    const first_name = parts[0] ?? "";
    const rest = parts.slice(1).join(" ");
    // The schema's minlength is 2, so a one-character surname is dropped rather
    // than failing the whole registration.
    return rest.length >= 2 ? { first_name, last_name: rest } : { first_name };
}

const hashIp = (ip?: string): string =>
    ip ? crypto.createHash("sha256").update(`${ip}${env.leadIpPepper}`).digest("hex").slice(0, 64) : "";

const ANSWER_TO_RESTRICTED: Record<string, string> = {
    "No restrictions": "no", none: "no",
    "Yes, some restrictions": "yes", some: "yes",
    "Not sure": "unsure", unsure: "unsure"
};
const ANSWER_TO_PARTNER: Record<string, string> = {
    Yes: "yes", yes: "yes",
    Maybe: "maybe", maybe: "maybe",
    "He won't": "no", no: "no"
};

/**
 * Welcome message after a buyer's WhatsApp number is proven — by the OTP on the
 * thank-you screen, or by her buying on WhatsApp itself.
 *
 * Best-effort and deliberately NOT awaited by callers: the verification itself
 * has already succeeded and been written, so a WhatsApp outage must not turn a
 * completed enrolment into an error the customer sees.
 */
export function sendFunnelWelcome(profileId: string, phone: string, firstName: string): void {
    if (env.msg91WaFunnelB1Template) {
        // The demo-week welcome (B1) already went out at payment, so
        // only today's class link is left to send here.
        sendTodayClassLink(profileId, phone).catch((error: any) => {
            logger.error(`funnel today-class link failed for ${profileId}: ${error?.message ?? error}`);
        });
    } else if (env.msg91WaFunnelWelcomeTemplate) {
        /**
         * ONE body variable — the first name — because the approved copy
         * carries the organisation name as fixed text ("Welcome to
         * Pregnancy 101."), not as a placeholder.
         *
         * The count here must equal the number of {{n}} in the approved
         * template EXACTLY. Send a spare and Meta rejects the message
         * for a parameter mismatch, while MSG91 still answers 200 and
         * our audit log still records success — accepted is not
         * delivered, so this failure mode is completely silent.
         */
        sendMsg91WaTemplate(phone, env.msg91WaFunnelWelcomeTemplate, {
            bodyValues: [firstName || 'there']
        }).then(async (welcome) => {
            // A buyer gets today's class link right after the welcome — never before it.
            if (welcome?.success) await sendTodayClassLink(profileId, phone);
        }).catch((error: any) => {
            logger.error(`funnel welcome message failed for ${profileId}: ${error?.message ?? error}`);
        });
    }
}

class FunnelRegisterRepository {
    /**
     * Creates the passwordless student.
     *
     * Mirrors the shape of the Google path (which already creates a
     * password-less student by synthesising the field it lacks), with two
     * deliberate differences:
     *
     *   - `signup_source: 'funnel'` is what authorises the relaxed validators.
     *   - `verified: false`. A phone typed into a public web form is not a
     *     confirmed phone, and setting true would be a lie in the database.
     *     It also matters mechanically: the model's post-save hook enrols every
     *     VERIFIED student into all "all students" permanent classes, so
     *     auto-verifying would put anonymous leads onto real class rosters with
     *     no path to remove them. It flips to true, through existing code, the
     *     moment she passes an OTP.
     */
    createFunnelStudent = async (input: FunnelRegisterInput) => {
        /**
         * A country_code means the client already sent a fully-qualified
         * number (its own dial code + national digits, concatenated — see
         * useFunnelRegistration.ts), so it is used as-is.
         *
         * normalizeMobile's guess ("bare 10 digits -> prepend 91") is WRONG
         * here for some countries: Singapore's dial code (65) plus its 8-digit
         * mobile number is *also* exactly 10 digits total, so running it
         * through that heuristic would silently mistake a Singapore number for
         * an Indian one and corrupt it. Only fall back to the guess when no
         * country_code was sent at all (an older client, or a direct API call
         * with a bare number).
         */
        const phone = input.country_code
            ? (input.phone || "").replace(/\D/g, "")
            : normalizeMobile(input.phone);
        const { first_name, last_name } = splitName(input.name);
        const answers = input.answers ?? {};

        const profileData: Record<string, unknown> = {
            first_name,
            ...(last_name ? { last_name } : {}),
            email: buildPlaceholderEmail(phone),
            phone,
            role: "student",
            signup_source: "funnel",
            status: "Not-Enrolled",
            verified: false,
            ...(answerFor(answers, 'profession') ? { work_profession: answerFor(answers, 'profession') } : {}),
            ...deriveFromWeek(answers.week, answerFor(answers, 'due_date', 'dueDate')),
            ...seedMedicalConditions(answerFor(answers, 'restriction', 'restrict'))
        };

        try {
            const profile = await Profile.create(profileData);
            return new serviceResponse<IUser>(true, 201, "Registered", profile as unknown as IUser);
        } catch (error: any) {
            // findByPhone runs before this, but two taps can still race between
            // the check and the insert. The unique index is the real authority.
            if (error?.code === 11000) {
                return new serviceResponse<null>(false, 409, "An account with this phone number already exists", null);
            }
            if (error?.name === "ValidationError") {
                const first = Object.values(error.errors || {})[0] as any;
                logger.error(`funnel-register validation failed: ${first?.message || error.message}`);
                return new serviceResponse<null>(false, 400, first?.message || "Invalid details", null);
            }
            logger.error(`funnel-register failed: ${error?.message ?? error}`);
            return new serviceResponse<null>(false, 500, "Failed to create account", null);
        }
    };

    /** Where a matched account came from, and whether it already owns this funnel's course. */
    getExistingAccountContext = async (profileId: string, funnelId?: string | null, funnelSlug?: string) => {
        const profile = await Profile.findById(profileId).select("signup_source createdAt").lean();
        const funnel = funnelId && isValidObjectId(funnelId)
            ? await Funnel.findById(funnelId).select("course_id").lean()
            : funnelSlug ? await Funnel.findOne({ slug: funnelSlug }).select("course_id").lean() : null;
        const courseId = funnel?.course_id ? String(funnel.course_id) : null;

        let alreadyEnrolled = false;
        if (courseId) {
            const enrollments = await Enrollment.find({ student_id: profileId, course_id: courseId }).select("status expire_date");
            alreadyEnrolled = enrollments.some((e) => e.status !== "inactive" && !isEnrollmentExpired(e));
        }

        return {
            signupSource: (profile as any)?.signup_source as string | undefined,
            createdAt: (profile as any)?.createdAt as Date | undefined,
            courseId,
            alreadyEnrolled
        };
    };

    /**
     * Records the submission. Best-effort by design: a reporting write must
     * never cost us a registration we have already completed.
     */
    recordLead = async (
        profileId: string,
        input: FunnelRegisterInput,
        meta: RequestMeta,
        isNewAccount: boolean
    ) => {
        const answers = input.answers ?? {};
        try {
            const lead = await FunnelLead.create({
                profile_id: profileId,
                funnel_slug: input.funnel_slug || "p101",
                funnel_id: input.funnel_id || null,
                answers: Object.entries(answers)
                    .filter(([, v]) => v !== undefined && v !== null && v !== "")
                    .map(([question_key, v]) => ({ question_key, answer: String(v) })),
                week: typeof answers.week === "number" ? answers.week : Number(answers.week) || undefined,
                first_baby: (() => {
                    const v = answerFor(answers, 'first_baby', 'first');
                    return v === undefined ? undefined : v === 'First baby' || v === 'first';
                })(),
                main_concern: answerFor(answers, 'concern'),
                exercise_restricted: (() => {
                    const v = answerFor(answers, 'restriction', 'restrict');
                    return v ? ANSWER_TO_RESTRICTED[v] : undefined;
                })(),
                partner_joining: (() => {
                    const v = answerFor(answers, 'partner');
                    return v ? ANSWER_TO_PARTNER[v] : undefined;
                })(),
                utm: input.utm ?? {},
                referrer: input.referrer ?? "",
                ip_hash: hashIp(meta.ip),
                user_agent: (meta.userAgent ?? "").slice(0, 400),
                gclid: clip(input.attribution?.gclid, 300),
                fbclid: clip(input.attribution?.fbclid, 500),
                fbp: clip(input.attribution?.fbp, 300),
                fbc: clip(input.attribution?.fbc, 600),
                is_new_account: isNewAccount
            });
            return new serviceResponse<IFunnelLead>(true, 201, "Lead recorded", lead);
        } catch (error: any) {
            logger.error(`funnel lead could not be recorded: ${error?.message ?? error}`);
            return new serviceResponse<null>(false, 500, "Lead not recorded", null);
        }
    };

    /**
     * Post-purchase profile completion from the thank-you screen.
     *
     * Targets the user by _id from the token, never by an email in the body.
     *
     * Deliberately NOT `POST /mandatory-info/update`, even though that endpoint
     * writes the same fields: it REQUIRES pregnancy_stage in the body and blanks
     * trimester/due_date/current_pregnancy_week whenever the stage is not
     * 'Pregnant' — so a thank-you-screen call that omitted the stage would wipe
     * the pregnancy data the quiz just derived. It also sets verified:true
     * unconditionally, which would fire the class-enrolment hook for someone who
     * never proved their phone.
     */
    /**
     * Sends a WhatsApp OTP to the number the customer wants to be reached on.
     *
     * Handles both cases the thank-you screen offers, because to the customer
     * they are one action:
     *   - the SAME number they signed up with -> just prove it
     *   - a DIFFERENT number                  -> prove the new one, then move to it
     *
     * The candidate is parked in `pending_phone`, never written to `phone`:
     * the number is the login identity, so assigning it before the code comes
     * back would let anyone type a stranger's number and then take that
     * account over through OTP login.
     *
     * Identified by _id from the token. Nothing in the body says who the user
     * is, so this cannot be pointed at someone else's account.
     */
    startPhoneVerification = async (userId: string, rawPhone: string) => {
        const digits = (rawPhone || "").replace(/\D/g, "");
        if (digits.length < 8) {
            return new serviceResponse<null>(false, 400, "Enter a valid WhatsApp number", null);
        }

        const profile = await Profile.findById(userId).select("_id email phone");
        if (!profile) return new serviceResponse<null>(false, 404, "Account not found", null);

        const isSameNumber = (profile.phone || "").replace(/\D/g, "") === digits;

        // Someone else already owns it. The unique index would reject the swap
        // later anyway; refusing now means the customer finds out before
        // spending a code rather than after.
        if (!isSameNumber) {
            const taken = await Profile.findOne({ phone: digits, _id: { $ne: profile._id } }).select("_id");
            if (taken) {
                return new serviceResponse<null>(false, 409, "That number is already used by another account.", null);
            }
        }

        const otp = Math.floor(100000 + Math.random() * 900000).toString();
        await Profile.updateOne(
            { _id: profile._id },
            {
                $set: {
                    otp,
                    otp_expiry: new Date(Date.now() + 10 * 60 * 1000),
                    otp_purpose: "funnel_phone",
                    otp_attempts: 0,
                    otp_locked_until: null,
                    pending_phone: isSameNumber ? null : digits
                }
            }
        );

        const sent = await sendMsg91Otp(digits, otp, env.msg91WaOtpTemplate);
        if (!sent?.success) {
            logger.error(`funnel phone OTP could not be sent to ${digits}`);
            return new serviceResponse<null>(false, 502, "We could not send the code. Please try again.", null);
        }

        // The OTP itself is never returned — see the resend-otp leak this
        // codebase already had to fix.
        return new serviceResponse<{ phone: string; changed: boolean }>(
            true, 200, "Code sent", { phone: digits, changed: !isSameNumber }
        );
    };

    /**
     * Confirms the code and, if a new number was pending, moves to it.
     *
     * Mirrors verifyPhoneNumberService's guards (lockout, purpose, attempt
     * budget, expiry) so this path is no weaker than the login one. `purpose`
     * matters especially here: without it a login code could be replayed to
     * complete a number change.
     */
    confirmPhoneVerification = async (userId: string, otp: string) => {
        const profile = await Profile.findById(userId)
            .select("_id email phone pending_phone otp otp_expiry otp_purpose otp_attempts otp_locked_until");
        if (!profile) return new serviceResponse<null>(false, 404, "Account not found", null);

        if (profile.otp_locked_until && new Date(profile.otp_locked_until) > new Date()) {
            return new serviceResponse<null>(false, 429, "Too many incorrect codes. Please request a new one in a few minutes.", null);
        }
        if (!profile.otp) {
            return new serviceResponse<null>(false, 400, "No active code. Please request a new one.", null);
        }
        if (profile.otp_purpose && profile.otp_purpose !== "funnel_phone") {
            return new serviceResponse<null>(false, 400, "That code was issued for a different action. Please request a new one.", null);
        }
        if (profile.otp !== String(otp)) {
            const attempts = (profile.otp_attempts ?? 0) + 1;
            const locked = attempts >= env.otpMaxAttempts;
            const update: Record<string, unknown> = { otp_attempts: attempts };
            if (locked) {
                // Clear the code on lockout so the same live code cannot be
                // ground down once the window reopens.
                update.otp_locked_until = new Date(Date.now() + env.otpLockoutMinutes * 60 * 1000);
                update.otp = null;
                update.otp_expiry = null;
            }
            await Profile.updateOne({ _id: profile._id }, { $set: update });
            return locked
                ? new serviceResponse<null>(false, 429, "Too many incorrect codes. Please request a new one in a few minutes.", null)
                : new serviceResponse<null>(false, 400, "That code was not right.", null);
        }
        if (profile.otp_expiry && new Date(profile.otp_expiry) < new Date()) {
            return new serviceResponse<null>(false, 400, "That code has expired. Please request a new one.", null);
        }

        const nextPhone = profile.pending_phone
            ? String(profile.pending_phone).replace(/\D/g, "")
            : profile.phone;

        try {
            // findOneAndUpdate, NOT updateOne: the model's post-findOneAndUpdate
            // hook is what enrols a newly verified student into the "all
            // students" permanent classes. updateOne would skip it silently.
            const updated = await Profile.findOneAndUpdate(
                { _id: profile._id },
                {
                    $set: {
                        phone: nextPhone,
                        pending_phone: null,
                        verified: true,
                        otp: null,
                        otp_expiry: null,
                        otp_purpose: null,
                        otp_attempts: 0,
                        otp_locked_until: null
                    }
                },
                { new: true }
            ).select("_id phone verified first_name");

            logger.info(`funnel phone verified for ${profile._id}${profile.pending_phone ? ' (number changed)' : ''}`);

            sendFunnelWelcome(String(profile._id), nextPhone, updated?.first_name || profile.first_name || 'there');
            return new serviceResponse<{ phone: string; verified: boolean }>(
                true, 200, "WhatsApp number verified", { phone: updated?.phone ?? nextPhone, verified: true }
            );
        } catch (error: any) {
            // Lost a race for the same number between the check and the write.
            if (error?.code === 11000) {
                await Profile.updateOne({ _id: profile._id }, { $set: { pending_phone: null } });
                return new serviceResponse<null>(false, 409, "That number is already used by another account.", null);
            }
            logger.error(`funnel phone verification failed: ${error?.message ?? error}`);
            return new serviceResponse<null>(false, 500, "We could not verify that number.", null);
        }
    };

    updateFunnelProfile = async (
        userId: string,
        patch: { address?: string; city?: string; pincode?: string; medical_conditions?: string; email?: string }
    ) => {
        const update: Record<string, unknown> = {};

        // The courier address is stored as one line, matching the existing field.
        const line = (patch.address ?? "").trim();
        const city = (patch.city ?? "").trim();
        if (line || city) update.address = [line, city].filter(Boolean).join(", ");
        if (patch.pincode) update.pincode = String(patch.pincode).replace(/\D/g, "").slice(0, 6);
        if (patch.medical_conditions?.trim()) update.medical_conditions = patch.medical_conditions.trim();

        let emailChanged = false;
        if (patch.email?.trim()) {
            const email = patch.email.trim().toLowerCase();
            if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
                return new serviceResponse<null>(false, 400, "Enter a valid email address", null);
            }
            const existing = await Profile.findOne({ email }).select("_id");
            if (existing && String(existing._id) !== String(userId)) {
                return new serviceResponse<null>(false, 409, "That email is already in use", null);
            }
            update.email = email;
            emailChanged = true;
        }

        if (Object.keys(update).length === 0) {
            return new serviceResponse<null>(false, 400, "Nothing to update", null);
        }

        try {
            const profile = await Profile.findByIdAndUpdate(userId, { $set: update }, { new: true })
                .select("_id first_name last_name email phone role address pincode medical_conditions");
            if (!profile) return new serviceResponse<null>(false, 404, "Profile not found", null);

            return new serviceResponse<{ profile: unknown; emailChanged: boolean }>(
                true, 200, "Details saved", { profile, emailChanged }
            );
        } catch (error: any) {
            if (error?.code === 11000) {
                return new serviceResponse<null>(false, 409, "That email is already in use", null);
            }
            logger.error(`funnel-profile update failed: ${error?.message ?? error}`);
            return new serviceResponse<null>(false, 500, "Could not save your details", null);
        }
    };
}

export default FunnelRegisterRepository;
