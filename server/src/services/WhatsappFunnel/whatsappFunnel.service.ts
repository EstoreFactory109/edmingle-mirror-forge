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
import { sendMsg91WaInteractive, sendMsg91WaText } from "@/services/Msg91/sendMsg91Otp.service";
import SubscriptionsService from "@/services/Payments/subscriptions.service";
import { findPaidTrialWeek } from "@/services/Payments/trialWeek";
import { periodWord } from "@/services/Payments/billingInterval";
import { trackFunnelSignup } from "@/services/Tracking/funnelConversions";
import { isEnrollmentExpired } from "@/utils/enrollmentExpiration";
import logger from "@/utils/logger";
import { isSameAmountWeekly } from "@/services/Funnel/funnelSeed";
import { REPLY_WITH_NUMBER, toInteractive } from "./buttons";
import { answerLeadQuestion, looksLikeQuestion, type LeadAnswer } from "./answerQuestion";
import { interpretChoice, interpretDueDate } from "./interpret";
import {
    GREETING_PATTERN, matchOption, normalizeDigits, parseAddress, parseDueDate, parseName,
    RESTART_PATTERN, SKIP_PATTERN, YES_PATTERN, type ChoiceOption
} from "./parse";

/**
 * The funnel on WhatsApp: a lead messages the business number and does
 * everything the website funnel does, by replying —
 *
 *   name → due date → the funnel's quiz questions → (language) → batch time
 *   → plan → YES → Razorpay payment link → paid → address → done
 *
 * or, for a funnel with the WhatsApp short flow switched on (prenatal):
 *
 *   name → due date → (language) → 7-day plan with Rita's message
 *   → the payment link right after it → paid
 *   → batch time → address → done
 *
 * Anything it cannot read is answered with the support number to call.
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

/**
 * Sends a reply. A question with options goes as tap-to-answer buttons (or a
 * list); if MSG91 refuses that, or buttons are switched off, the same message
 * goes as text with numbers to reply with.
 */
async function send(phone: string, text: string): Promise<void> {
    const interactive = env.whatsappFunnelButtons ? toInteractive(text) : null;
    if (interactive) {
        const tapped = await sendMsg91WaInteractive(phone, interactive);
        if (tapped.success) return;
        logger.warn(`WhatsApp funnel: buttons to ${phone} not sent (${tapped.message}); sending text instead`);
    }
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

/**
 * The options as WhatsApp shows them, numbers in bold. The copy everywhere is
 * written for someone who is not technical and may be tired or anxious: short
 * lines, everyday words, one thing to do, and an example of what to send.
 */
function numbered(options: ChoiceOption[]): string {
    return options.map((o, i) => `*${i + 1}.* ${o.label}`).join("\n");
}


/** "Priya Sharma" -> "Priya": messages greet her by first name. */
const firstName = (session: Session) => String(session.name ?? "").trim().split(/\s+/)[0] || "there";

const isShortFlow = (funnel: any) => funnel?.whatsapp_short_flow === true;

const supportPhone = (funnel: any) => String(funnel?.branding?.support_phone || env.funnelSupportPhone);

/** The line under anything she wrote that we could not use. */
const supportLine = (funnel: any) => `Need help? Call or WhatsApp us on *${supportPhone(funnel)}* 📞`;

/** At most this many of her questions go to the model in one session; after that, the support number. */
export const MAX_QUESTIONS_PER_SESSION = 10;
/** Opens the reply to a question the model could not answer; the support line follows. */
const NOT_SURE = "I'm not sure about that 🙏";

const maskPhone = (phone: string) => phone.replace(/\d(?=\d{4})/g, "•");

/**
 * Her message was not an answer to the step: is it a question we can answer
 * from the funnel's facts? Medical messages never go to the model (the caller
 * gives the doctor/108 reply), and the switch off means today's behaviour.
 */
async function askAboutIt(session: Session, funnel: any, text: string, stepPrompt: string): Promise<{ session: Session; answer: LeadAnswer }> {
    if (!env.whatsappFunnelQa || !funnel || !text || isMedicalConcern(text)) return { session, answer: { kind: "not_a_question" } };
    if ((session.qa_count ?? 0) >= MAX_QUESTIONS_PER_SESSION) {
        return { session, answer: looksLikeQuestion(text) ? { kind: "unknown" } : { kind: "not_a_question" } };
    }
    const language = languageOptions(funnel).find((l) => l.id === session.language_option_id);
    const batch = batchOptionsFor(funnel, session).find((b) => b.id === session.batch_option_id);
    const answer = await answerLeadQuestion(text, funnel, {
        stepPrompt,
        languageLabel: language?.label ?? null,
        batchLabel: batch?.label ?? null,
        paymentLink: session.step === "awaiting_payment" ? session.payment_link ?? null : null,
        introVideo: introVideosFor(funnel.whatsapp_intro_videos ?? "", language?.label ?? null)[0] ?? null
    });
    const patch: Partial<IWhatsappFunnelSession> = { qa_count: (session.qa_count ?? 0) + 1 };
    if (answer.kind !== "not_a_question") {
        patch.last_question = text.slice(0, 1000);
        patch.last_answer = answer.kind === "answer" ? answer.reply.slice(0, 1000) : null;
        logger.info(`WhatsApp funnel: question from ${maskPhone(session.phone)} on ${session.step}: ${answer.kind === "answer" ? "answered" : "support number"} (${env.whatsappFunnelQaModel})`);
    }
    return { session: await save(session, patch), answer };
}

/** The question for the step she is on, exactly as she should see it. */
function promptFor(session: Session, funnel: any): string {
    switch (session.step) {
        case "name":
            return "What is your name? 😊";
        case "due_date":
            return "When is your baby due? 🤰\nFor example: *14 March 2027*\n\nNot sure of the date? Just tell me the month, like *5 months*.";
        case "question": {
            const q = quizQuestions(funnel)[session.question_index];
            if (q.kind === "slider") {
                const s = q.slider ?? {};
                return `${q.title}\n\n👉 Reply with a number from ${s.min} to ${s.max}`;
            }
            return `${q.title}\n\n${numbered(q.options)}\n\n${REPLY_WITH_NUMBER}`;
        }
        case "language":
            return `Which language do you want your classes in? 🗣️\n\n${numbered(languageOptions(funnel))}\n\n${REPLY_WITH_NUMBER}`;
        case "batch":
            return `What time is best for your class? 🕐\n(Indian time, same time on every class day)\n\n${numbered(batchOptionsFor(funnel, session))}\n\n${REPLY_WITH_NUMBER}`;
        case "confirm":
            return "Reply *YES* to get the payment link 👍";
        case "address":
            return "Please send your full address with *pincode*.\nFor example: Flat 12, Shanti Nagar, Pune 411045";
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

async function isFormerStudentQuestion(profileId: unknown, text: string): Promise<boolean> {
    if (!text || GREETING_PATTERN.test(text) || RESTART_PATTERN.test(text)) return false;
    if (!(await isAutomationEnabled("whatsapp_assistant"))) return false;
    if (!(await Enrollment.exists({ student_id: profileId, payment_status: "paid" }))) return false;
    const lower = text.toLowerCase();
    const slugs = await Funnel.find({ status: "published" }).select("slug").lean();
    return !slugs.some((f: any) => f.slug && lower.includes(f.slug));
}

function funnelCourseIds(funnel: any): string[] {
    return [String(funnel.course_id), ...languageOptions(funnel).map((l) => String(l.course_id))];
}

// ---------------------------------------------------------------------------
// Which program
// ---------------------------------------------------------------------------

interface ProgramOption {
    funnel: any;
    label: string;
}

/** The name she sees: the admin's WhatsApp menu name, else the funnel name tidied ("P101 … - English" dropped). */
function programLabel(funnel: any): string {
    const custom = String(funnel.whatsapp_label ?? "").trim();
    if (custom) return custom;
    const cleaned = String(funnel.name ?? "")
        .replace(/^P101\s+/i, "")
        .replace(/\s*[-–]\s*(English|Hindi|Marathi)\s*$/i, "")
        .trim();
    return cleaned || funnel.slug;
}

/**
 * The programs a lead chooses from: every published funnel, except one whose
 * courses another published funnel already offers — so the Hindi-only funnel
 * is not listed beside the combined one that has a Hindi choice, and a new
 * funnel for a new course appears on its own. The default funnel comes first,
 * then the newest.
 */
function programMenu(published: any[]): ProgramOption[] {
    const courses = new Map(published.map((f) => [String(f._id), new Set(funnelCourseIds(f))]));
    const covers = (outer: any, inner: any) => [...courses.get(String(inner._id))!].every((id) => courses.get(String(outer._id))!.has(id));
    const ordered = [...published].sort((a, b) =>
        a.slug === env.whatsappFunnelDefaultSlug ? -1
            : b.slug === env.whatsappFunnelDefaultSlug ? 1
                : new Date(b.published_at ?? 0).getTime() - new Date(a.published_at ?? 0).getTime());
    const kept: any[] = [];
    for (const funnel of ordered) {
        const size = courses.get(String(funnel._id))!.size;
        const offeredByBigger = ordered.some((other) =>
            other !== funnel && courses.get(String(other._id))!.size > size && covers(other, funnel));
        const offeredAlready = kept.some((other) => covers(other, funnel));
        if (!offeredByBigger && !offeredAlready) kept.push(funnel);
    }
    return kept.map((funnel) => ({ funnel, label: programLabel(funnel) }));
}

/** A program her message already names — a funnel slug (from an ad's pre-filled text) or "trying to conceive" words. */
function namedProgram(text: string, published: any[], menu: ProgramOption[]): any | null {
    const lower = text.toLowerCase();
    const bySlug = [...published]
        .sort((a, b) => b.slug.length - a.slug.length)
        .find((f) => lower.includes(f.slug));
    if (bySlug) return bySlug;
    if (PRECONCEPTION_WORDS.test(text)) {
        return menu.find((o) => /preconception|conceiv/i.test(`${o.funnel.slug} ${o.funnel.name} ${o.label}`))?.funnel ?? null;
    }
    return null;
}

function programPrompt(menu: ProgramOption[]): string {
    return `Thank you for choosing a healthy pregnancy 🌸\n\nPlease help us understand where you are 👇\n\n${numbered(menu.map((o) => ({ id: String(o.funnel._id), label: o.label })))}\n\n${REPLY_WITH_NUMBER}`;
}

// ---------------------------------------------------------------------------
// Steps
// ---------------------------------------------------------------------------

async function startSession(phone: string, text: string, profile: any | null): Promise<boolean> {
    const published = await Funnel.find({ status: "published" }).lean();
    const menu = programMenu(published);
    if (menu.length === 0) {
        logger.error("WhatsApp funnel: no published funnel to start");
        return false;
    }
    await WhatsappFunnelSession.deleteOne({ phone });
    const org = menu[0].funnel.branding?.org_name || "Pregnancy 101";
    const welcome = `Namaste 🙏 Welcome to ${org}!`;

    // Her message already says which program, or there is only one: no need to ask.
    const direct = namedProgram(text, published, menu) ?? (menu.length === 1 ? menu[0].funnel : null);
    const created = await WhatsappFunnelSession.create({
        phone,
        funnel_id: direct?._id ?? null,
        funnel_slug: direct?.slug ?? null,
        step: direct ? "name" : "program",
        question_index: 0,
        answers: {},
        profile_id: profile?._id ?? null
    });
    const session = created.toObject() as Session;

    if (direct) {
        await send(phone, `${welcome}\n\n${await beginFunnel(session, direct, profile)}`);
        logger.info(`WhatsApp funnel: ${phone} started ${direct.slug}`);
    } else {
        await send(phone, `${welcome}\n\n${programPrompt(menu)}`);
        logger.info(`WhatsApp funnel: ${phone} asked to choose a program (${menu.length})`);
    }
    return true;
}

/** Starts the chosen funnel: its offer in one line, then her name (or straight on if her account has one). */
async function beginFunnel(session: Session, funnel: any, profile: any | null): Promise<string> {
    session = await save(session, { funnel_id: funnel._id, funnel_slug: funnel.slug, step: "name", misses: 0 });
    const first = inr(funnel.offer?.first_period_amount ?? env.funnelFirstPeriodAmountPaise);
    const days = funnel.offer?.first_period_days ?? env.funnelFirstPeriodDays;
    // Short flow (prenatal): straight to her name, no offer line yet — the plan carries the price.
    const offer = isShortFlow(funnel)
        ? "Congratulations on your pregnancy! 🎉"
        : `Join *${days} days of pre-recorded classes* with Rita ma'am for just *${first}*.\n\n` +
          "Let me ask you a few small questions to make your plan 😊";
    const knownName = parseName(String(profile?.first_name ?? ""));
    if (knownName) {
        // Her name is already on her account; go straight to the next question.
        session = await advanceAfterName(session, funnel, knownName);
        return `${offer}\n\nHi ${knownName}! 👋\n${promptFor(session, funnel)}`;
    }
    return `${offer}\n\n${promptFor(session, funnel)}`;
}

/** Her answer to "You can start with" (which program). */
async function answerProgram(session: Session, text: string): Promise<string> {
    const published = await Funnel.find({ status: "published" }).lean();
    const menu = programMenu(published);
    if (menu.length === 0) return "Sorry, something went wrong 🙏 Our team will message you shortly.";
    if (!text || GREETING_PATTERN.test(text)) return `Welcome back! 😊\n\n${programPrompt(menu)}`;

    const options = menu.map((o) => ({ id: String(o.funnel._id), label: o.label }));
    const index = matchOption(text, options)
        ?? (() => {
            const named = namedProgram(text, published, menu);
            const at = named ? menu.findIndex((o) => String(o.funnel._id) === String(named._id)) : -1;
            return at >= 0 ? at : null;
        })()
        ?? await interpretChoice("Which program are you looking for?", options, text);
    if (index === null) {
        const asked = await askAboutIt(session, menu[0].funnel, text, programPrompt(menu));
        session = asked.session;
        if (asked.answer.kind === "answer") return `${asked.answer.reply}\n\n${programPrompt(menu)}`;
        const misses = (session.misses ?? 0) + 1;
        await save(session, { misses });
        const medical = isMedicalConcern(text) ? `${LEAD_MEDICAL_REPLY}\n\n` : "";
        const lead = asked.answer.kind === "unknown" ? NOT_SURE : "Sorry, I didn't understand 🙏";
        return `${medical}${lead}\n\n${programPrompt(menu)}\n\n${supportLine(menu[0].funnel)}`;
    }
    const chosen = menu[index];
    logger.info(`WhatsApp funnel: ${session.phone} chose ${chosen.funnel.slug}`);
    const echo = isShortFlow(chosen.funnel) ? "" : `${chosen.label} ✅\n\n`;
    return `${echo}${await beginFunnel(session, chosen.funnel, await findProfile(session.phone))}`;
}

async function advanceAfterName(session: Session, funnel: any, name: string): Promise<Session> {
    if (showsDueDate(funnel)) return save(session, { name, step: "due_date", misses: 0 });
    return save(session, { name, step: "question", question_index: 0, misses: 0 });
}

/** After the last quiz answer: create or find her account and record the lead, as the website does. */
async function finishQuiz(session: Session, funnel: any, before = ""): Promise<{ session: Session; reply: string }> {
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
            reply: "Sorry, something went wrong 🙏 Please send any message in a few minutes and we'll continue."
        };
    }

    if (await hasActiveAccess(profile._id, funnelCourseIds(funnel))) {
        session = await save(session, { profile_id: profile._id, step: "done" });
        return {
            session,
            reply: "You already have this course 🎉 Your class video link will come here on WhatsApp before every scheduled class."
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
        return toBatchOrPlan(session, funnel, `${before}Thank you, ${firstName(session)}! 😊 Your plan is almost ready.`);
    }
    return { session, reply: `${before}Thank you, ${firstName(session)}! 😊 Your plan is almost ready.\n\n${promptFor(session, funnel)}` };
}

async function toBatchOrPlan(session: Session, funnel: any, lead: string): Promise<{ session: Session; reply: string }> {
    if (isShortFlow(funnel)) {
        // The plan, then the payment link straight after it; batch time is asked after payment.
        // Should the link fail to open, sendDueGoAheads tries again 5 minutes later.
        session = await save(session, { step: "confirm", batch_option_id: null, offer_sent_at: new Date(), go_ahead_sent_at: null, misses: 0 });
        await send(session.phone, `${lead}\n\n${await shortPlan(session, funnel)}`);
        const days = funnel.offer?.first_period_days ?? env.funnelFirstPeriodDays;
        const link = await createPaymentLink(session, funnel);
        return { session: link.session, reply: `Ready to start your ${days}-day pre-recorded classes with Rita ma'am? 😊\n\n${link.reply}` };
    }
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

const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/**
 * The intro videos for her language, from the funnel's "English: https://…"
 * lines. A line with no language goes to everyone.
 */
export function introVideosFor(spec: string, languageLabel: string | null): string[] {
    const lines = String(spec ?? "").split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const urls: string[] = [];
    for (const line of lines) {
        const m = line.match(/^(.*?)[\s:\-–]*?(https?:\/\/\S+)$/i);
        if (!m) continue;
        const label = m[1].replace(/[:\-–\s]+$/, "").trim().toLowerCase();
        if (!label || (languageLabel && label === languageLabel.trim().toLowerCase())) urls.push(m[2]);
    }
    // Labelled lines but none for her language (or no language chosen): the first one.
    if (urls.length === 0) {
        const first = lines.map((l) => l.match(/https?:\/\/\S+/)?.[0]).find(Boolean);
        if (first) urls.push(first);
    }
    return urls;
}

/**
 * The short flow's plan: her first week day by day, Rita's message, and the
 * price with the Autopay terms — everything she agrees to before the link.
 */
async function shortPlan(session: Session, funnel: any): Promise<string> {
    const offer = funnel.offer ?? {};
    const days = offer.first_period_days ?? env.funnelFirstPeriodDays;
    const language = languageOptions(funnel).find((l) => l.id === session.language_option_id);
    const rows = ((funnel.content?.week_one?.rows ?? []) as any[])
        .filter((r) => r?.session_title)
        .sort((a, b) => ((a.day_of_week + 6) % 7) - ((b.day_of_week + 6) % 7));
    const rita = String(funnel.trainer?.video_url ?? "").trim();
    const start = new Date(Date.now() + days * DAY_MS);
    const mandateMax = inr(offer.mandate_max_amount ?? offer.recurring_amount);

    const lines = [`Here is your ${days}-day plan, ${firstName(session)}! 🌸`];
    if (language) lines.push(`🗣️ Language: ${language.label}`);
    if (rows.length) {
        lines.push("", "📅 *Your first week of pre-recorded classes*");
        for (const r of rows) lines.push(`${DAY_NAMES[r.day_of_week] ?? ""}: ${r.session_title}`);
        // Partner yoga (B6) is a bonus sent on its own, so it is not in the website's week; listed here for her.
        if (!rows.some((r) => r.day_of_week === 0)) lines.push("Sun: Partner Yoga");
    }
    // The introduction class link is kept for the follow-up to anyone who has not paid.
    if (rita) lines.push("", `🎥 Rita ma'am sent you a special message:\n${rita}`);
    lines.push(
        "",
        `💰 Just *${inr(offer.first_period_amount ?? env.funnelFirstPeriodAmountPaise)}* for ${days} days of guided classes`,
        `📅 From ${formatIstDate(start)}: ${inr(offer.recurring_amount)} per ${periodWord(offer.recurring_interval)}`,
        `(Paid automatically from your UPI, up to ${mandateMax} a ${periodWord(offer.recurring_interval)}. We remind you before every payment, and you can stop it anytime from your UPI app.)`,
        "",
        "You can choose your batch timings after joining 😊"
    );
    return lines.join("\n");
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

    const lines = [`Your plan is ready, ${firstName(session)}! 🎉`, ""];
    if (language) lines.push(`🗣️ Language: ${language.label}`);
    else if (course?.title) lines.push(`📚 ${course.title}`);
    if (batch) lines.push(`🕐 Class time: ${batch.label} (Indian time)`);
    lines.push("");
    const mandateMax = inr(offer.mandate_max_amount ?? offer.recurring_amount);
    if (trialPaid) {
        lines.push("✅ Your first week is already paid. Nothing to pay today.");
        lines.push(`📅 Then ${inr(offer.recurring_amount)} per ${periodWord(offer.recurring_interval)}`);
    } else {
        const todayAmount = offer.first_period_amount ?? env.funnelFirstPeriodAmountPaise;
        if (isSameAmountWeekly(offer.recurring_interval, todayAmount, offer.recurring_amount)) {
            // ₹99 today and ₹99 every week: say so, so the ₹99 is not read as a one-off trial.
            lines.push(`💰 Today: *${inr(todayAmount)}* for week 1 of pre-recorded classes`);
            lines.push(`📅 Then *${inr(offer.recurring_amount)} every week* from ${formatIstDate(start)}, until you cancel`);
        } else {
            lines.push(`💰 Today: just *${inr(todayAmount)}* for ${days} days of pre-recorded classes`);
            lines.push(`📅 From ${formatIstDate(start)}: ${inr(offer.recurring_amount)} per ${periodWord(offer.recurring_interval)}`);
        }
    }
    lines.push(`(Paid automatically from your UPI, up to ${mandateMax} a ${periodWord(offer.recurring_interval)}. We remind you before every payment, and you can stop it anytime from your UPI app.)`);
    lines.push("", "Reply *YES* to get the payment link 👍");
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
        answers: session.answers as Record<string, unknown>,
        channel: "whatsapp" as const
    };
    let result: any = await subscriptions().createFunnelSubscription(String(session.profile_id), input);
    if (!result?.success && result?.data?.code === "ALREADY_SUBSCRIBED" && await retireExpiredLink(session.profile_id, session.course_id)) {
        result = await subscriptions().createFunnelSubscription(String(session.profile_id), input);
    }

    if (!result?.success) {
        if (result?.data?.code === "ALREADY_SUBSCRIBED") {
            session = await save(session, { step: "done" });
            return { session, reply: "You already have this course 🎉 Your class video link will come here on WhatsApp before every scheduled class." };
        }
        logger.error(`WhatsApp funnel: payment link for ${session.phone} failed: ${result?.message}`);
        return {
            session,
            reply: "Sorry, the payment link didn't open just now 🙏 Please reply *YES* again in a minute."
        };
    }

    const local: any = await RazorpaySubscription.findById(result.data.localSubscriptionId).select("short_url expire_by").lean();
    const link = local?.short_url;
    if (!link) {
        logger.error(`WhatsApp funnel: subscription ${result.data.localSubscriptionId} has no payment link`);
        return {
            session,
            reply: "Sorry, the payment link didn't open just now 🙏 Please reply *YES* again in a minute."
        };
    }

    session = await save(session, {
        step: "awaiting_payment",
        local_subscription_id: new Types.ObjectId(String(result.data.localSubscriptionId)),
        payment_link: link,
        go_ahead_sent_at: session.go_ahead_sent_at ?? new Date(),
        misses: 0
    });
    const minutes = funnel.offer?.auth_window_minutes ?? 30;
    const due = Number(result.data.upfrontAmountPaise ?? 0);
    return {
        session,
        reply:
            `Here is your payment link 👇\n${link}\n\n` +
            "1️⃣ Open the link\n" +
            (due > 0 ? `2️⃣ Pay ${inr(due)} with GPay, PhonePe or Paytm\n` : "2️⃣ Choose GPay, PhonePe or Paytm\n") +
            '3️⃣ Say yes when your UPI app asks to allow "Autopay"\n\n' +
            `The link works for ${minutes} minutes. I'll message you here once it's done 😊`
    };
}

async function paymentStatusReply(session: Session, funnel: any): Promise<{ session: Session; reply: string }> {
    const sub: any = session.local_subscription_id
        ? await RazorpaySubscription.findById(session.local_subscription_id).select("state expire_by short_url").lean()
        : null;
    if (sub && ["authenticated", "active"].includes(sub.state)) {
        const paid = await markPaid(session, funnel);
        return { session: paid ?? session, reply: paid ? paidMessage(paid, funnel) : promptFor(session, funnel) };
    }
    if (sub?.state === "created" && sub.expire_by && new Date(sub.expire_by).getTime() > Date.now()) {
        return {
            session,
            reply: `Here is your payment link again 👇\n${session.payment_link}\n\nOnce you pay, I'll message you here 😊\n\n${supportLine(funnel)}`
        };
    }
    session = await save(session, { step: "confirm", payment_link: null, misses: 0 });
    return { session, reply: "Your payment link has expired ⏰\nReply *YES* and I'll send you a new one." };
}

/**
 * Moves an awaiting-payment session to the address step, once. Atomic, because
 * the webhook, the status poll and reconciliation can all report the same
 * approval, and so can her next message.
 */
async function markPaid(session: Session, funnel: any): Promise<Session | null> {
    // Short flow: the batch time is chosen now, after payment.
    const pickBatch = isShortFlow(funnel) && !session.batch_option_id && batchOptionsFor(funnel, session).length > 0;
    const updated = await WhatsappFunnelSession.findOneAndUpdate(
        { _id: session._id, step: "awaiting_payment" },
        { $set: { step: pickBatch ? "batch" : "address", paid_at: new Date(), misses: 0 } },
        { new: true }
    ).lean();
    if (!updated) return null;
    // Today's class link needs her batch, so with the batch still to choose it waits for that.
    await verifyNumber(updated as Session, !pickBatch);
    return updated as Session;
}

/**
 * She bought from this number, so the number is proven — the same outcome as
 * the website's post-purchase OTP, with the same welcome. findOneAndUpdate,
 * not updateOne: the Profile hook that enrols a verified student into the
 * all-students classes only fires on it.
 */
async function verifyNumber(session: Session, welcome = true): Promise<void> {
    if (!session.profile_id) return;
    const updated: any = await Profile.findOneAndUpdate(
        { _id: session.profile_id, verified: { $ne: true } },
        { $set: { verified: true } },
        { new: true }
    ).select("_id phone first_name");
    if (updated && welcome) sendFunnelWelcome(String(updated._id), String(updated.phone), updated.first_name || session.name || "there");
}

/**
 * Short flow, after payment: the batch she picked goes on her subscription
 * and she joins it — the same join the website's checkout does at payment —
 * then the welcome and today's class link that waited for it.
 */
async function joinBatchAfterPayment(session: Session, funnel: any, option: any): Promise<void> {
    if (option?.batch_id && session.local_subscription_id) {
        const sub = await RazorpaySubscription.findOneAndUpdate(
            { _id: session.local_subscription_id, $or: [{ batch_id: null }, { batch_id: { $exists: false } }] },
            { $set: { batch_id: option.batch_id, batch_joined: false } },
            { new: true }
        );
        if (sub) {
            const SubscriptionsRepository = (await import("@/repository/Payments/subscriptions.repository")).default;
            await new SubscriptionsRepository().joinPickedBatch(sub as any);
        }
    } else {
        logger.warn(`WhatsApp funnel: ${session.phone} picked batch ${option?.id} with no batch to join (funnel ${funnel.slug})`);
    }
    const profile: any = session.profile_id ? await Profile.findById(session.profile_id).select("_id phone first_name").lean() : null;
    if (profile) sendFunnelWelcome(String(profile._id), String(profile.phone), profile.first_name || session.name || "there");
}

function paidMessage(session: Session, funnel: any): string {
    if (session.step === "batch") {
        return [
            `Payment done ✅ Welcome to ${funnel.branding?.org_name || "Pregnancy 101"}, ${firstName(session)}! 🎉`,
            "",
            promptFor(session, funnel)
        ].join("\n");
    }
    const batch = batchOptionsFor(funnel, session).find((b) => b.id === session.batch_option_id);
    const thanks = funnel.content?.thanks ?? {};
    return [
        `Payment done ✅ Welcome to ${funnel.branding?.org_name || "Pregnancy 101"}, ${firstName(session)}! 🎉`,
        "",
        ...(batch ? [`🕐 Your class time: ${batch.label}`] : []),
        "Your class video link will come here on WhatsApp before every scheduled class.",
        "",
        `📦 ${thanks.address_heading || "Where should we send your book?"}`,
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
        const funnel: any = await Funnel.findById(session.funnel_id).lean();
        const paid = await markPaid(session, funnel);
        if (!paid) return;
        await send(paid.phone, paidMessage(paid, funnel));
        logger.info(`WhatsApp funnel: ${paid.phone} paid (subscription ${localSubscriptionId})`);
    } catch (error: any) {
        logger.error(`WhatsApp funnel: paid notice failed for ${localSubscriptionId}: ${error?.message ?? error}`);
    }
}

/** One reply to one message on the step she is on. */
async function answerStep(session: Session, funnel: any, text: string, now: Date): Promise<{ session: Session; reply: string }> {
    const clean = normalizeDigits(text).trim();

    /** She gets the step again, with the support number. */
    const missed = async (hint: string) => {
        const misses = (session.misses ?? 0) + 1;
        session = await save(session, { misses });
        const medical = isMedicalConcern(clean) ? `${LEAD_MEDICAL_REPLY}\n\n` : "";
        const restart = misses >= 3 ? " Or type *START AGAIN* to begin again." : "";
        return { session, reply: `${medical}${hint}\n\n${promptFor(session, funnel)}\n\n${supportLine(funnel)}${restart}` };
    };
    /** Her message is not an answer: answer it if it is a question we can, then ask the step again. */
    const answered = (answer: LeadAnswer) =>
        answer.kind === "answer" ? { session, reply: `${answer.reply}\n\n${promptFor(session, funnel)}` } : null;
    const miss = async (hint: string) => {
        const asked = await askAboutIt(session, funnel, clean, promptFor(session, funnel));
        session = asked.session;
        return answered(asked.answer) ?? missed(asked.answer.kind === "unknown" ? NOT_SURE : hint);
    };

    switch (session.step) {
        case "name": {
            // "Kitni fees hai?" must not become her name.
            if (looksLikeQuestion(clean)) {
                const asked = await askAboutIt(session, funnel, clean, promptFor(session, funnel));
                session = asked.session;
                const reply = answered(asked.answer);
                if (reply) return reply;
                if (asked.answer.kind === "unknown" || isMedicalConcern(clean)) return missed(NOT_SURE);
            }
            const name = parseName(clean);
            if (!name) return missed("Please type just your name 🙏");
            session = await advanceAfterName(session, funnel, name);
            return { session, reply: `Nice to meet you, ${name.split(" ")[0]}! 😊\n\n${promptFor(session, funnel)}` };
        }

        case "due_date": {
            const due = parseDueDate(clean, now) ?? await interpretDueDate(clean, now);
            if (!due) return miss("Sorry, I didn't understand the date 🙏");
            if (isShortFlow(funnel) || quizQuestions(funnel).length === 0) {
                // No quiz questions: her account and plan come straight after the date.
                session = await save(session, {
                    answers: { ...session.answers, [weekKey(funnel)]: due.week, due_date: due.due_date }, misses: 0
                });
                return finishQuiz(session, funnel, `You are about *${due.week} weeks* pregnant 🤰\n\n`);
            }
            session = await save(session, {
                answers: { ...session.answers, [weekKey(funnel)]: due.week, due_date: due.due_date },
                step: "question", question_index: 0, misses: 0
            });
            return { session, reply: `Thank you! You are about *${due.week} weeks* pregnant 🤰\n\n${promptFor(session, funnel)}` };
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
            if (value === null) return miss("Sorry, I didn't understand 🙏");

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
            if (index === null) return miss("Sorry, I didn't understand 🙏");
            const chosen = languageOptions(funnel)[index];
            session = await save(session, { language_option_id: chosen.id, course_id: chosen.course_id, misses: 0 });
            return toBatchOrPlan(session, funnel, `${chosen.label} ✅`);
        }

        case "batch": {
            const options = batchOptionsFor(funnel, session).map((b) => ({ id: b.id, label: b.label }));
            const index = matchOption(clean, options) ?? await interpretChoice("Which batch time suits you?", options, clean);
            if (index === null) return miss("Sorry, I didn't understand 🙏");
            if (session.paid_at) {
                // Short flow: she has paid and now picks her time.
                const option = batchOptionsFor(funnel, session)[index];
                session = await save(session, { batch_option_id: option.id, step: "address", misses: 0 });
                await joinBatchAfterPayment(session, funnel, option);
                const thanks = funnel.content?.thanks ?? {};
                return {
                    session,
                    reply: [
                        `🕐 Your class time: *${option.label}* ✅`,
                        "Your class video link will come here on WhatsApp before every scheduled class.",
                        "",
                        `📦 ${thanks.address_heading || "Where should we send your book?"}`,
                        promptFor(session, funnel)
                    ].join("\n")
                };
            }
            session = await save(session, { batch_option_id: options[index].id, step: "confirm", misses: 0 });
            return { session, reply: await planSummary(session, funnel) };
        }

        case "confirm": {
            if (YES_PATTERN.test(clean)) return createPaymentLink(session, funnel);
            const asked = await askAboutIt(session, funnel, clean, promptFor(session, funnel));
            session = asked.session;
            const reply = answered(asked.answer);
            if (reply) return reply;
            const medical = isMedicalConcern(clean) ? `${LEAD_MEDICAL_REPLY}\n\n` : "";
            const lead = asked.answer.kind === "unknown" ? `${NOT_SURE}\n` : "";
            return {
                session,
                reply: `${medical}${lead}${supportLine(funnel)}\n\nWhenever you're ready to join, reply *YES* for the payment link 😊`
            };
        }

        case "awaiting_payment": {
            const status = await paymentStatusReply(session, funnel);
            // Paid: the welcome and next step, nothing else.
            if (status.session.paid_at) return status;
            session = status.session;
            const asked = await askAboutIt(session, funnel, clean, status.reply);
            session = asked.session;
            if (asked.answer.kind === "answer") return { session, reply: `${asked.answer.reply}\n\n${status.reply}` };
            const medical = isMedicalConcern(clean) ? LEAD_MEDICAL_REPLY : "";
            const lead = asked.answer.kind === "unknown" ? NOT_SURE : "";
            if (!medical && !lead) return status;
            const support = status.reply.includes(supportPhone(funnel)) ? "" : `\n\n${supportLine(funnel)}`;
            return { session, reply: `${[medical, lead].filter(Boolean).join("\n\n")}\n\n${status.reply}${support}` };
        }

        case "address": {
            if (SKIP_PATTERN.test(clean)) {
                session = await save(session, { step: "done" });
                return { session, reply: "No problem 😊 Our team will ask you for the address later.\nYour class video link will come here on WhatsApp before every scheduled class 🌸" };
            }
            const address = parseAddress(clean);
            if (!address) return miss("Please send the full address *with pincode* 🙏 (or type *SKIP* to send it later)");
            const saved: any = await registerRepository.updateFunnelProfile(String(session.profile_id), address);
            if (!saved?.success) {
                logger.error(`WhatsApp funnel: address for ${session.phone} not saved: ${saved?.message}`);
                return { session, reply: "Sorry, something went wrong 🙏 Please send your address again in a minute." };
            }
            session = await save(session, { step: "done" });
            const note = funnel.content?.thanks?.address_note || "";
            return {
                session,
                reply: `Thank you, ${firstName(session)}! 🙏 Address saved.${note ? `\n${note}` : ""}\n\nYour class video link will come here on WhatsApp before every scheduled class. See you in class! 🌸`
            };
        }

        default:
            return { session, reply: "" };
    }
}

/** Short flow: when the link could not be created with the plan, how long before trying again. */
export const GO_AHEAD_DELAY_MS = 5 * 60 * 1000;
/** Free-form WhatsApp is allowed only within 24 hours of her last message; stay well inside it. */
const GO_AHEAD_MAX_AGE_MS = 23 * 60 * 60 * 1000;

/**
 * Short flow: the payment link goes with the plan; when it could not be
 * created then, this sends it 5 minutes later. Run every minute
 * by the WhatsApp funnel automation. Each session is claimed before sending,
 * so two runs (or two servers) never send it twice.
 */
export async function sendDueGoAheads(now: Date = new Date()): Promise<number> {
    if (!(await isAutomationEnabled("whatsapp_funnel"))) return 0;
    const due = await WhatsappFunnelSession.find({
        step: "confirm",
        go_ahead_sent_at: null,
        offer_sent_at: { $ne: null, $lte: new Date(now.getTime() - GO_AHEAD_DELAY_MS), $gte: new Date(now.getTime() - GO_AHEAD_MAX_AGE_MS) }
    }).limit(50).lean();

    let sent = 0;
    for (const row of due) {
        try {
            const claimed = await WhatsappFunnelSession.findOneAndUpdate(
                { _id: row._id, step: "confirm", go_ahead_sent_at: null },
                { $set: { go_ahead_sent_at: now } },
                { new: true }
            ).lean() as Session | null;
            if (!claimed) continue;
            const funnel: any = await Funnel.findById(claimed.funnel_id).lean();
            if (!funnel || !isShortFlow(funnel)) continue;
            const days = funnel.offer?.first_period_days ?? env.funnelFirstPeriodDays;
            const { reply } = await createPaymentLink(claimed, funnel);
            await send(claimed.phone, `Hi ${firstName(claimed)}! 😊 Ready to start your ${days}-day pre-recorded classes with Rita ma'am?\n\n${reply}`);
            sent += 1;
            logger.info(`WhatsApp funnel: payment link sent to ${claimed.phone} after the plan`);
        } catch (error: any) {
            logger.error(`WhatsApp funnel: follow-up for ${row.phone} failed: ${error?.message ?? error}`);
        }
    }
    return sent;
}

/** Short flow: how long after the payment link an unpaid lead gets the introduction class. */
export const INTRO_FOLLOW_UP_MS = 30 * 60 * 1000;

/**
 * Short flow: 30 minutes after the payment link, if she has not paid, the
 * introduction class in her language — then her link, or a YES button for a
 * fresh one when it has run out. Once per session. A free-form chat message,
 * so only within 24 hours of her last message (the plan answered it).
 */
export async function sendDueIntroFollowUps(now: Date = new Date()): Promise<number> {
    if (!(await isAutomationEnabled("whatsapp_funnel"))) return 0;
    const due = await WhatsappFunnelSession.find({
        step: "awaiting_payment",
        paid_at: null,
        intro_followup_sent_at: null,
        go_ahead_sent_at: { $ne: null, $lte: new Date(now.getTime() - INTRO_FOLLOW_UP_MS) },
        offer_sent_at: { $ne: null, $gte: new Date(now.getTime() - GO_AHEAD_MAX_AGE_MS) }
    }).limit(50).lean();

    let sent = 0;
    for (const row of due) {
        try {
            const claimed = await WhatsappFunnelSession.findOneAndUpdate(
                { _id: row._id, step: "awaiting_payment", intro_followup_sent_at: null },
                { $set: { intro_followup_sent_at: now } },
                { new: true }
            ).lean() as Session | null;
            if (!claimed) continue;
            const funnel: any = await Funnel.findById(claimed.funnel_id).lean();
            if (!funnel || !isShortFlow(funnel)) continue;
            const language = languageOptions(funnel).find((l) => l.id === claimed.language_option_id);
            const video = introVideosFor(funnel.whatsapp_intro_videos, language?.label ?? null)[0];
            if (!video) continue;

            const sub: any = claimed.local_subscription_id
                ? await RazorpaySubscription.findById(claimed.local_subscription_id).select("state expire_by").lean()
                : null;
            if (sub && ["authenticated", "active"].includes(sub.state)) continue; // paid; the paid notice handles her
            const linkOpen = sub?.state === "created" && sub.expire_by && new Date(sub.expire_by).getTime() > now.getTime() + 5 * 60 * 1000;
            let next: string;
            if (linkOpen && claimed.payment_link) {
                next = `Whenever you're ready, here is your payment link 👇\n${claimed.payment_link}`;
            } else {
                await save(claimed, { step: "confirm", payment_link: null, misses: 0 });
                next = "Ready to join? Reply *YES* and I'll send you a fresh payment link 👍";
            }
            await send(claimed.phone, `Hi ${firstName(claimed)}! 😊 See how Rita ma'am's classes work 👇\n\n🎥 Watch our introduction class:\n${video}\n\n${next}`);
            sent += 1;
            logger.info(`WhatsApp funnel: introduction class sent to ${claimed.phone} (not paid after 30 minutes)`);
        } catch (error: any) {
            logger.error(`WhatsApp funnel: introduction follow-up for ${row.phone} failed: ${error?.message ?? error}`);
        }
    }
    return sent;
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
            // A former student with a question or a problem ("my class link isn't
            // coming") is the assistant's, which knows her account. Hi, START AGAIN
            // or an ad's message naming a program still opens the funnel to rejoin.
            if (profile && await isFormerStudentQuestion(profile._id, clean)) return false;
            if (session?.step === "done" && !RESTART_PATTERN.test(clean) && session.paid_at) return false;
            if (await isOverMessageLimit(phone, now)) return true;
            return await startSession(phone, clean, profile);
        }

        if (await isOverMessageLimit(phone, now)) return true;

        if (session!.step === "program" && !RESTART_PATTERN.test(clean)) {
            await send(phone, await answerProgram(session!, clean));
            return true;
        }

        const funnel: any = session!.funnel_id ? await Funnel.findById(session!.funnel_id).lean() : null;
        if (!funnel || RESTART_PATTERN.test(clean)) {
            // Unpaid only: after payment, RESTART would not undo anything.
            if (session!.paid_at) {
                await send(phone, promptFor(session!, funnel));
                return true;
            }
            return await startSession(phone, clean, await findProfile(phone));
        }

        if (!clean) {
            await send(phone, `Please type your answer 🙏 I can't listen to voice notes or see photos.\n\n${promptFor(session!, funnel)}`);
            return true;
        }

        // She came back and said hi: carry on where she was, never "didn't understand".
        // (Not on the name step, where "Hi" is not a name anyway and the re-ask is the same.)
        if (GREETING_PATTERN.test(clean) && session!.step !== "awaiting_payment") {
            const prompt = session!.step === "confirm" ? await planSummary(session!, funnel) : promptFor(session!, funnel);
            await send(phone, `Welcome back! 😊 Let's continue.\n\n${prompt}`);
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
