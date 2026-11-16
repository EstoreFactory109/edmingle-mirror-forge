import { Types } from "mongoose";
import { env } from "@/config/configurations";
import Course from "@/models/Courses/course.model";
import Enrollment from "@/models/EnrollmentAndStudentManagement/enrollments.model";
import Funnel from "@/models/Funnel/funnel.model";
import RazorpaySubscription from "@/models/Payments/subscription.model";
import Profile from "@/models/Profile/profile.model";
import WhatsappFunnelSession, { type IWhatsappFunnelSession, type WhatsappFunnelStep } from "@/models/AuditLog/whatsappFunnelSession.model";
import FunnelRegisterRepository, { sendFunnelWelcome } from "@/repository/Users/funnelRegister.repository";
import StudentRepository from "@/repository/Users/student.repository";
import { isAutomationEnabled } from "@/services/AutomationControl/automationControl.service";
import { isAllowedWhatsappTester, isOverMessageLimit } from "@/services/Assistant/studentAssistant.service";
import { isMedicalConcern } from "@/services/Assistant/safety";
import { formatIstDate } from "@/services/Funnel/funnelSchedule";
import { splitDialCode, isValidFunnelPhone } from "@/services/Funnel/funnelCountryCodes";
import { sendMsg91WaText } from "@/services/Msg91/sendMsg91Otp.service";
import SubscriptionsService from "@/services/Payments/subscriptions.service";
import { findPaidTrialWeek } from "@/services/Payments/trialWeek";
import { trackFunnelSignup } from "@/services/Tracking/funnelConversions";
import { isEnrollmentExpired } from "@/utils/enrollmentExpiration";
import logger from "@/utils/logger";
import { interpretChoice, interpretDueDate } from "./interpret";
import {
    matchOption, normalizeDigits, parseAddress, parseDueDate, parseName,
    RESTART_PATTERN, SKIP_PATTERN, YES_PATTERN, type ChoiceOption
} from "./parse";

/**
 * The funnel on WhatsApp: a lead messages the business number and does
 * everything the website funnel does, by replying —
 *
 *   name → due date → the funnel's quiz questions → (language) → batch time
 *   → plan → YES → Razorpay payment link → paid → address → done
 *
 * Built on the website's own pieces so the two cannot drift: the same funnel
 * document (questions, batches, offer), the same student creation and lead
 * record (funnelRegister.repository), the same subscription creation
 * (SubscriptionsService.createFunnelSubscription — nothing about the price is
 * decided here), and the same activation, which the Razorpay webhook runs
 * whichever way the mandate was approved.
 *
 * One deliberate difference from the website: a number that already has an
 * account can buy here. The website refuses that, because typing a stranger's
 * number there must not hand you her account; on WhatsApp the message itself
 * comes from the number, so it is already proven.
 *
 * Never throws: the webhook has already answered MSG91.
 */

const DAY_MS = 24 * 60 * 60 * 1000;
const SESSION_STALE_MS = 7 * DAY_MS;
/** Razorpay refuses an approval after expire_by; a little slack for clock skew. */
const EXPIRED_LINK_SLACK_MS = 2 * 60 * 1000;

const PRECONCEPTION_WORDS = /\b(conceive|conceiving|preconception|pre-conception|ttc|trying for a baby|trying to get pregnant|planning (?:a |for )?(?:baby|pregnancy)|fertility|pcos|pcod)\b/i;

const LEAD_MEDICAL_REPLY =
    "For anything about your health or your baby, please contact your doctor right away. In an emergency call 108.";

const registerRepository = new FunnelRegisterRepository();
const studentRepository = new StudentRepository();
// Created on first use: the Razorpay client throws at construction when its
// keys are not set, which must not break whatever merely imports this module.
let subscriptionsService: SubscriptionsService | null = null;
const subscriptions = () => (subscriptionsService ??= new SubscriptionsService());

type Session = IWhatsappFunnelSession & { _id: Types.ObjectId };

const inr = (paise: number) => `₹${(Math.round(paise) / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;

async function send(phone: string, text: string): Promise<void> {
    const result = await sendMsg91WaText(phone, text);
    if (!result.success) logger.error(`WhatsApp funnel: message to ${phone} not sent: ${result.message}`);
}

async function save(session: Session, patch: Partial<IWhatsappFunnelSession>): Promise<Session> {
    Object.assign(session, patch);
    await WhatsappFunnelSession.updateOne({ _id: session._id }, { $set: patch });
    return session;
}

// ---------------------------------------------------------------------------
// The funnel's questions and options
// ---------------------------------------------------------------------------

function quizQuestions(funnel: any): any[] {
    return ((funnel?.content?.quiz?.questions ?? []) as any[])
        .filter((q) => q.kind === "choice" || q.kind === "slider");
}

function showsDueDate(funnel: any): boolean {
    return funnel?.content?.quiz?.show_due_date !== false;
}

/** The key the website stores the week under: the name/date question's id. */
function weekKey(funnel: any): string {
    const nameDate = ((funnel?.content?.quiz?.questions ?? []) as any[]).find((q) => q.kind === "name_date");
    return nameDate?.id || "week";
}

function languageOptions(funnel: any): any[] {
    return (funnel?.language_options ?? []) as any[];
}

function batchOptionsFor(funnel: any, session: Session): any[] {
    if (funnel?.content?.batch_options_are_placeholder) return [];
    const language = languageOptions(funnel).find((l) => l.id === session.language_option_id);
    const options = language?.batch_options?.length ? language.batch_options : funnel?.content?.batch_options;
    return ((options ?? []) as any[]).filter((b) => b?.id && b?.label);
}

function numbered(options: ChoiceOption[]): string {
    return options.map((o, i) => `${i + 1}. ${o.label}`).join("\n");
}

function totalSteps(funnel: any): number {
    return 1 + (showsDueDate(funnel) ? 1 : 0) + quizQuestions(funnel).length;
}

/** The question for the step she is on, exactly as she should see it. */
function promptFor(session: Session, funnel: any): string {
    const total = totalSteps(funnel);
    switch (session.step) {
        case "name":
            return `(1 of ${total}) What's your first name?`;
        case "due_date":
            return `(2 of ${total}) When is your baby due? Reply with the date, like 14/03/2027, or how many weeks pregnant you are, like "22 weeks".`;
        case "question": {
            const q = quizQuestions(funnel)[session.question_index];
            const n = 1 + (showsDueDate(funnel) ? 1 : 0) + session.question_index + 1;
            if (q.kind === "slider") {
                const s = q.slider ?? {};
                return `(${n} of ${total}) ${q.title}\nReply with a number from ${s.min} to ${s.max}${s.unit_label ? ` (${s.unit_label})` : ""}.`;
            }
            return `(${n} of ${total}) ${q.title}\n${numbered(q.options)}\n\nReply with the number.`;
        }
        case "language":
            return `Which language would you like your classes in?\n${numbered(languageOptions(funnel))}\n\nReply with the number.`;
        case "batch":
            return `Which batch time suits you? All times are IST, and the class runs at the same time every class day.\n${numbered(batchOptionsFor(funnel, session))}\n\nReply with the number.`;
        case "confirm":
            return "Reply YES to get your secure payment link.";
        case "address":
            return "Please send your full address for the courier, with your city and 6-digit pincode, in one message.";
        default:
            return "";
    }
}

// ---------------------------------------------------------------------------
// Who is writing, and which funnel
// ---------------------------------------------------------------------------

function phoneParts(phone: string): { cc: string; national: string } {
    const digits = phone.replace(/\D/g, "");
    const split = splitDialCode(digits);
    if (split && isValidFunnelPhone(split.cc, split.national)) return split;
    return { cc: "91", national: digits.slice(-10) };
}

async function findProfile(phone: string): Promise<any | null> {
    const { cc, national } = phoneParts(phone);
    const match: any = await studentRepository.findSignupMatch(cc, national);
    return match?.kind === "exists" ? match.profile : null;
}

/** Whether she already has paid, current access to any course. */
async function hasActiveAccess(profileId: unknown, courseIds?: string[]): Promise<boolean> {
    const enrollments = await Enrollment.find({
        student_id: profileId,
        payment_status: "paid",
        ...(courseIds ? { course_id: { $in: courseIds } } : {})
    }).select("status expire_date").lean();
    return enrollments.some((e: any) => e.status !== "inactive" && !isEnrollmentExpired(e));
}

/** A funnel slug she named, "trying to conceive" words, or the default funnel. */
async function pickFunnel(text: string): Promise<any | null> {
    const published = await Funnel.find({ status: "published" }).select("slug").lean();
    const lower = text.toLowerCase();
    const named = [...published]
        .sort((a: any, b: any) => b.slug.length - a.slug.length)
        .find((f: any) => lower.includes(f.slug));
    const slug = (named as any)?.slug
        ?? (PRECONCEPTION_WORDS.test(text) && published.some((f: any) => f.slug === "preconception") ? "preconception" : null)
        ?? env.whatsappFunnelDefaultSlug;
    return Funnel.findOne({ slug, status: "published" }).lean();
}

function funnelCourseIds(funnel: any): string[] {
    return [String(funnel.course_id), ...languageOptions(funnel).map((l) => String(l.course_id))];
}

// ---------------------------------------------------------------------------
// Steps
// ---------------------------------------------------------------------------

async function startSession(phone: string, text: string, profile: any | null): Promise<boolean> {
    const funnel: any = await pickFunnel(text);
    if (!funnel) {
        logger.error(`WhatsApp funnel: no published funnel to start (default ${env.whatsappFunnelDefaultSlug})`);
        return false;
    }
    const knownName = parseName(String(profile?.first_name ?? ""));
    await WhatsappFunnelSession.deleteOne({ phone });
    const created = await WhatsappFunnelSession.create({
        phone,
        funnel_id: funnel._id,
        funnel_slug: funnel.slug,
        step: "name",
        question_index: 0,
        answers: {},
        profile_id: profile?._id ?? null
    });
    let session = created.toObject() as Session;

    const org = funnel.branding?.org_name || "Pregnancy 101";
    const first = inr(funnel.offer?.first_period_amount ?? env.funnelFirstPeriodAmountPaise);
    const days = funnel.offer?.first_period_days ?? env.funnelFirstPeriodDays;
    const intro =
        `Hi! Welcome to ${org} 🌸\n` +
        `Start with ${days} days of live classes with Rita ma'am for just ${first}. ` +
        `Let's build your plan in a few quick questions — reply RESTART any time to start over.`;

    if (knownName) {
        // Her name is already on her account; go straight to the next question.
        session = await advanceAfterName(session, funnel, knownName);
        await send(phone, `${intro}\n\nHi ${knownName}!\n${promptFor(session, funnel)}`);
    } else {
        await send(phone, `${intro}\n\n${promptFor(session, funnel)}`);
    }
    logger.info(`WhatsApp funnel: ${phone} started ${funnel.slug}`);
    return true;
}

async function advanceAfterName(session: Session, funnel: any, name: string): Promise<Session> {
    if (showsDueDate(funnel)) return save(session, { name, step: "due_date", misses: 0 });
    return save(session, { name, step: "question", question_index: 0, misses: 0 });
}

/** After the last quiz answer: create or find her account and record the lead, as the website does. */
async function finishQuiz(session: Session, funnel: any): Promise<{ session: Session; reply: string }> {
    const answers = session.answers ?? {};
    const { cc, national } = phoneParts(session.phone);
    const input = {
        name: session.name || "there",
        phone: `${cc}${national}`,
        country_code: cc,
        funnel_slug: funnel.slug,
        funnel_id: String(funnel._id),
        answers: answers as any,
        utm: { source: "whatsapp", medium: "chat", campaign: funnel.slug, content: "", term: "" },
        referrer: ""
    };
    const meta = { userAgent: "WhatsApp" };

    let profile: any = await findProfile(session.phone);
    let isNew = false;
    if (!profile) {
        const created: any = await registerRepository.createFunnelStudent(input);
        if (created?.success && created.data) {
            profile = created.data;
            isNew = true;
        } else if (created?.status === 409) {
            profile = await findProfile(session.phone);
        }
    }
    if (!profile) {
        logger.error(`WhatsApp funnel: could not create an account for ${session.phone}`);
        return {
            session,
            reply: `Sorry, something went wrong saving your details. Please send any message in a few minutes to try again.`
        };
    }

    if (await hasActiveAccess(profile._id, funnelCourseIds(funnel))) {
        session = await save(session, { profile_id: profile._id, step: "done" });
        return {
            session,
            reply: "You already have this program 🎉 Your class links come here on WhatsApp, and you can see everything in the student portal: " +
                `${env.funnelPublicBaseUrl}/student/dashboard`
        };
    }

    const lead: any = await registerRepository.recordLead(String(profile._id), input, meta, isNew);
    if (lead?.data?._id) void trackFunnelSignup(lead.data._id, { userAgent: "WhatsApp" });

    const languages = languageOptions(funnel);
    if (languages.length >= 2) {
        session = await save(session, { profile_id: profile._id, lead_id: lead?.data?._id ?? null, step: "language", misses: 0 });
    } else {
        session = await save(session, {
            profile_id: profile._id, lead_id: lead?.data?._id ?? null,
            course_id: languages[0]?.course_id ?? funnel.course_id, language_option_id: languages[0]?.id ?? null,
            misses: 0
        });
        return toBatchOrPlan(session, funnel, `Thank you, ${session.name}! Your plan is ready.`);
    }
    return { session, reply: `Thank you, ${session.name}! Your plan is ready.\n\n${promptFor(session, funnel)}` };
}

async function toBatchOrPlan(session: Session, funnel: any, lead: string): Promise<{ session: Session; reply: string }> {
    if (batchOptionsFor(funnel, session).length > 0) {
        session = await save(session, { step: "batch", misses: 0 });
        return { session, reply: `${lead}\n\n${promptFor(session, funnel)}` };
    }
    session = await save(session, { step: "confirm", batch_option_id: null, misses: 0 });
    return { session, reply: `${lead}\n\n${await planSummary(session, funnel)}` };
}

/** Fills the funnel's own {{placeholders}} in consent copy. */
function fillCopy(template: string, vars: Record<string, string>): string {
    return template.replace(/\{\{\s*(\w+)\s*\}\}/g, (m, key) => vars[key] ?? m);
}

/** The plan and the mandate she is agreeing to, from the funnel's offer — the same figures the website shows. */
async function planSummary(session: Session, funnel: any): Promise<string> {
    const offer = funnel.offer ?? {};
    const course: any = await Course.findById(session.course_id).select("title").lean();
    const language = languageOptions(funnel).find((l) => l.id === session.language_option_id);
    const batch = batchOptionsFor(funnel, session).find((b) => b.id === session.batch_option_id);
    const days = offer.first_period_days ?? env.funnelFirstPeriodDays;
    const start = new Date(Date.now() + days * DAY_MS);
    const trialPaid = session.profile_id && session.course_id
        ? Boolean(await findPaidTrialWeek(session.profile_id, session.course_id))
        : false;

    const lines = [`Your plan, ${session.name}:`];
    lines.push(`• ${course?.title ?? "Your course"}${language ? ` (${language.label})` : ""}`);
    if (batch) lines.push(`• Batch: ${batch.label} IST`);
    if (trialPaid) {
        lines.push("• Your first week is already paid, so nothing is due today");
        lines.push(`• Your monthly plan of ${inr(offer.recurring_amount)} restarts by UPI Autopay`);
    } else {
        lines.push(`• ${inr(offer.first_period_amount ?? env.funnelFirstPeriodAmountPaise)} today for the first ${days} days of live classes`);
        lines.push(`• Then ${inr(offer.recurring_amount)}/month from ${formatIstDate(start)}, by UPI Autopay`);
    }
    lines.push("• Cancel any time from your UPI app. We remind you before every debit.");
    if (offer.consent_text) {
        lines.push("", fillCopy(offer.consent_text, {
            mandate_max: inr(offer.mandate_max_amount ?? offer.recurring_amount),
            start_date: formatIstDate(start),
            recurring_amount: inr(offer.recurring_amount),
            first_period_days: String(days)
        }));
    }
    lines.push("", "Reply YES to get your secure payment link.");
    return lines.join("\n");
}

/**
 * A 'created' mandate whose approval window has passed is dead at Razorpay
 * (it refuses an approval after expire_by), but it still blocks a new one
 * until reconciliation marks it. Retire it here so she can get a fresh link.
 */
async function retireExpiredLink(profileId: unknown, courseId: unknown): Promise<boolean> {
    const result = await RazorpaySubscription.updateMany(
        {
            student_id: profileId, course_id: courseId, state: "created",
            expire_by: { $lt: new Date(Date.now() - EXPIRED_LINK_SLACK_MS) }
        },
        { $set: { state: "expired" } }
    );
    return (result.modifiedCount ?? 0) > 0;
}

async function createPaymentLink(session: Session, funnel: any): Promise<{ session: Session; reply: string }> {
    const input = {
        course_id: String(session.course_id),
        funnel_slug: funnel.slug,
        funnel_id: String(funnel._id),
        batch_option_id: session.batch_option_id ?? undefined,
        answers: session.answers as Record<string, unknown>
    };
    let result: any = await subscriptions().createFunnelSubscription(String(session.profile_id), input);
    if (!result?.success && result?.data?.code === "ALREADY_SUBSCRIBED" && await retireExpiredLink(session.profile_id, session.course_id)) {
        result = await subscriptions().createFunnelSubscription(String(session.profile_id), input);
    }

    if (!result?.success) {
        if (result?.data?.code === "ALREADY_SUBSCRIBED") {
            session = await save(session, { step: "done" });
            return { session, reply: "You already have an active plan for this course 🎉 Your class links come here on WhatsApp." };
        }
        logger.error(`WhatsApp funnel: payment link for ${session.phone} failed: ${result?.message}`);
        return {
            session,
            reply: `Sorry, I couldn't create your payment link just now. Reply YES to try again in a minute.`
        };
    }

    const local: any = await RazorpaySubscription.findById(result.data.localSubscriptionId).select("short_url expire_by").lean();
    const link = local?.short_url;
    if (!link) {
        logger.error(`WhatsApp funnel: subscription ${result.data.localSubscriptionId} has no payment link`);
        return {
            session,
            reply: `Sorry, I couldn't create your payment link just now. Reply YES to try again in a minute.`
        };
    }

    session = await save(session, {
        step: "awaiting_payment",
        local_subscription_id: new Types.ObjectId(String(result.data.localSubscriptionId)),
        payment_link: link,
        misses: 0
    });
    const minutes = funnel.offer?.auth_window_minutes ?? 30;
    const due = Number(result.data.upfrontAmountPaise ?? 0);
    return {
        session,
        reply:
            `Here's your secure Razorpay payment link (valid for ${minutes} minutes):\n${link}\n\n` +
            (due > 0 ? `Pay ${inr(due)} and approve UPI Autopay in your UPI app. ` : "Approve UPI Autopay in your UPI app. ") +
            "I'll message you here as soon as it's done."
    };
}

async function paymentStatusReply(session: Session, funnel: any): Promise<{ session: Session; reply: string }> {
    const sub: any = session.local_subscription_id
        ? await RazorpaySubscription.findById(session.local_subscription_id).select("state expire_by short_url").lean()
        : null;
    if (sub && ["authenticated", "active"].includes(sub.state)) {
        const paid = await markPaid(session);
        return { session: paid ?? session, reply: paid ? paidMessage(paid, funnel) : promptFor(session, funnel) };
    }
    if (sub?.state === "created" && sub.expire_by && new Date(sub.expire_by).getTime() > Date.now()) {
        return {
            session,
            reply: `Your payment link is still open:\n${session.payment_link}\n\nOnce you approve it in your UPI app, I'll confirm here. Questions? Our team will reply.`
        };
    }
    session = await save(session, { step: "confirm", payment_link: null, misses: 0 });
    return { session, reply: "That payment link has expired. Reply YES and I'll send you a new one." };
}

/**
 * Moves an awaiting-payment session to the address step, once. Atomic, because
 * the webhook, the status poll and reconciliation can all report the same
 * approval, and so can her next message.
 */
async function markPaid(session: Session): Promise<Session | null> {
    const updated = await WhatsappFunnelSession.findOneAndUpdate(
        { _id: session._id, step: "awaiting_payment" },
        { $set: { step: "address", paid_at: new Date(), misses: 0 } },
        { new: true }
    ).lean();
    if (!updated) return null;
    await verifyNumber(updated as Session);
    return updated as Session;
}

/**
 * She bought from this number, so the number is proven — the same outcome as
 * the website's post-purchase OTP, with the same welcome. findOneAndUpdate,
 * not updateOne: the Profile hook that enrols a verified student into the
 * all-students classes only fires on it.
 */
async function verifyNumber(session: Session): Promise<void> {
    if (!session.profile_id) return;
    const updated: any = await Profile.findOneAndUpdate(
        { _id: session.profile_id, verified: { $ne: true } },
        { $set: { verified: true } },
        { new: true }
    ).select("_id phone first_name");
    if (updated) sendFunnelWelcome(String(updated._id), String(updated.phone), updated.first_name || session.name || "there");
}

function paidMessage(session: Session, funnel: any): string {
    const batch = batchOptionsFor(funnel, session).find((b) => b.id === session.batch_option_id);
    const thanks = funnel.content?.thanks ?? {};
    return [
        `Payment received ✅ Welcome to ${funnel.branding?.org_name || "Pregnancy 101"}, ${session.name}!`,
        batch ? `Your batch is ${batch.label} IST. Your class joining link will come here on WhatsApp.` : "Your class joining link will come here on WhatsApp.",
        "",
        `${thanks.address_heading || "Where should the book go?"} ${thanks.address_note || ""}`.trim(),
        promptFor({ ...session, step: "address" } as Session, funnel)
    ].join("\n");
}

/**
 * Called when a mandate is approved (from the subscription webhook handler,
 * whichever path reported it). Tells a WhatsApp buyer straight away and asks
 * for her address. A no-op for website purchases.
 */
export async function notifyWhatsappFunnelPaid(localSubscriptionId: string): Promise<void> {
    try {
        const session = await WhatsappFunnelSession.findOne({
            local_subscription_id: localSubscriptionId, step: "awaiting_payment"
        }).lean() as Session | null;
        if (!session) return;
        const paid = await markPaid(session);
        if (!paid) return;
        const funnel: any = await Funnel.findById(paid.funnel_id).lean();
        await send(paid.phone, paidMessage(paid, funnel));
        logger.info(`WhatsApp funnel: ${paid.phone} paid (subscription ${localSubscriptionId})`);
    } catch (error: any) {
        logger.error(`WhatsApp funnel: paid notice failed for ${localSubscriptionId}: ${error?.message ?? error}`);
    }
}

/** One reply to one message on the step she is on. */
async function answerStep(session: Session, funnel: any, text: string, now: Date): Promise<{ session: Session; reply: string }> {
    const clean = normalizeDigits(text).trim();

    const miss = async (hint: string) => {
        const misses = (session.misses ?? 0) + 1;
        session = await save(session, { misses });
        const medical = isMedicalConcern(clean) ? `${LEAD_MEDICAL_REPLY}\n\n` : "";
        const help = misses >= 3 ? "\n\n(Reply RESTART to start over, or type your question and our team will help.)" : "";
        return { session, reply: `${medical}${hint}\n\n${promptFor(session, funnel)}${help}` };
    };

    switch (session.step) {
        case "name": {
            const name = parseName(clean);
            if (!name) return miss("Please send just your first name.");
            session = await advanceAfterName(session, funnel, name);
            return { session, reply: `Lovely to meet you, ${name}!\n\n${promptFor(session, funnel)}` };
        }

        case "due_date": {
            const due = parseDueDate(clean, now) ?? await interpretDueDate(clean, now);
            if (!due) return miss("I couldn't read that date.");
            session = await save(session, {
                answers: { ...session.answers, [weekKey(funnel)]: due.week, due_date: due.due_date },
                step: "question", question_index: 0, misses: 0
            });
            return { session, reply: `Got it — that's about week ${due.week}.\n\n${promptFor(session, funnel)}` };
        }

        case "question": {
            const questions = quizQuestions(funnel);
            const q = questions[session.question_index];
            let value: string | number | null = null;
            if (q.kind === "slider") {
                const n = Number(clean.match(/\d+/)?.[0]);
                const s = q.slider ?? {};
                if (Number.isFinite(n) && n >= s.min && n <= s.max) value = n;
            } else {
                const options: ChoiceOption[] = q.options ?? [];
                const index = matchOption(clean, options) ?? await interpretChoice(q.title, options, clean);
                if (index !== null) value = options[index].id;
            }
            if (value === null) return miss("Sorry, I didn't catch that.");

            const answers = { ...session.answers, [q.id]: value };
            if (session.question_index + 1 < questions.length) {
                session = await save(session, { answers, question_index: session.question_index + 1, misses: 0 });
                return { session, reply: promptFor(session, funnel) };
            }
            session = await save(session, { answers, misses: 0 });
            return finishQuiz(session, funnel);
        }

        case "language": {
            const options = languageOptions(funnel).map((l) => ({ id: l.id, label: l.label }));
            const index = matchOption(clean, options) ?? await interpretChoice("Which language would you like your classes in?", options, clean);
            if (index === null) return miss("Please pick a language from the list.");
            const chosen = languageOptions(funnel)[index];
            session = await save(session, { language_option_id: chosen.id, course_id: chosen.course_id, misses: 0 });
            return toBatchOrPlan(session, funnel, `${chosen.label} it is.`);
        }

        case "batch": {
            const options = batchOptionsFor(funnel, session).map((b) => ({ id: b.id, label: b.label }));
            const index = matchOption(clean, options) ?? await interpretChoice("Which batch time suits you?", options, clean);
            if (index === null) return miss("Please pick a time from the list.");
            session = await save(session, { batch_option_id: options[index].id, step: "confirm", misses: 0 });
            return { session, reply: await planSummary(session, funnel) };
        }

        case "confirm": {
            if (YES_PATTERN.test(clean)) return createPaymentLink(session, funnel);
            return {
                session,
                reply: "No problem — take your time. Reply YES whenever you're ready for your payment link, or RESTART to change your answers."
            };
        }

        case "awaiting_payment":
            return paymentStatusReply(session, funnel);

        case "address": {
            if (SKIP_PATTERN.test(clean)) {
                session = await save(session, { step: "done" });
                return { session, reply: "No problem. Our team will message you for the address. Your class link will come here on WhatsApp 🌸" };
            }
            const address = parseAddress(clean);
            if (!address) return miss("I need the full address with the 6-digit pincode (or reply SKIP to send it later).");
            const saved: any = await registerRepository.updateFunnelProfile(String(session.profile_id), address);
            if (!saved?.success) {
                logger.error(`WhatsApp funnel: address for ${session.phone} not saved: ${saved?.message}`);
                return { session, reply: "Sorry, I couldn't save that just now. Please send it again in a minute." };
            }
            session = await save(session, { step: "done" });
            const note = funnel.content?.thanks?.address_note || "";
            return {
                session,
                reply: `Thank you, ${session.name}! Address saved. ${note}\n\nYour class joining link will come here on WhatsApp before each class. See you in class 🌸`.replace(/\s+\n/g, "\n")
            };
        }

        default:
            return { session, reply: "" };
    }
}

/**
 * Handles one inbound WhatsApp message if it belongs to the funnel.
 *
 * Returns false when it does not — the switch is off, the number is not a
 * tester while testing, or she is already a current student (and not midway
 * through buying) — so the caller can pass it to the student assistant.
 */
export async function handleFunnelMessage(phone: string, text: string, now: Date = new Date()): Promise<boolean> {
    try {
        if (!(await isAutomationEnabled("whatsapp_funnel"))) return false;
        if (!isAllowedWhatsappTester(phone)) return false;

        const clean = (text ?? "").trim();
        let session = await WhatsappFunnelSession.findOne({ phone }).lean() as Session | null;

        // A session left alone for a week is dropped (a paid one is kept, finished).
        if (session && session.step !== "done" && now.getTime() - new Date(session.updatedAt ?? now).getTime() > SESSION_STALE_MS) {
            if (session.paid_at) {
                await WhatsappFunnelSession.updateOne({ _id: session._id }, { $set: { step: "done" } });
                session = { ...session, step: "done" as WhatsappFunnelStep };
            } else {
                await WhatsappFunnelSession.deleteOne({ _id: session._id });
                session = null;
            }
        }

        const midway = session && session.step !== "done";
        if (!midway) {
            // Current students are the assistant's; everyone else is a lead.
            const profile = await findProfile(phone);
            if (profile && await hasActiveAccess(profile._id)) return false;
            if (session?.step === "done" && !RESTART_PATTERN.test(clean) && session.paid_at) return false;
            if (await isOverMessageLimit(phone, now)) return true;
            return await startSession(phone, clean, profile);
        }

        if (await isOverMessageLimit(phone, now)) return true;

        const funnel: any = await Funnel.findById(session!.funnel_id).lean();
        if (!funnel || RESTART_PATTERN.test(clean)) {
            // Unpaid only: after payment, RESTART would not undo anything.
            if (session!.paid_at) {
                await send(phone, promptFor(session!, funnel));
                return true;
            }
            return await startSession(phone, clean, await findProfile(phone));
        }

        if (!clean) {
            await send(phone, `Please type your answer — I can't read voice notes, photos or files.\n\n${promptFor(session!, funnel)}`);
            return true;
        }

        const { reply } = await answerStep(session!, funnel, clean, now);
        if (reply) await send(phone, reply);
        return true;
    } catch (error: any) {
        logger.error(`WhatsApp funnel: message from ${phone} failed: ${error?.message ?? error}`);
        return true;
    }
}
