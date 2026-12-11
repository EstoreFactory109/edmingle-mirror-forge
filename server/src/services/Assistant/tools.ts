import { env } from "@/config/configurations";
import WhatsappLog from "@/models/AuditLog/whatsappLog.model";
import ExtraClass from "@/models/Courses/extraClass.model";
import Enrollment from "@/models/EnrollmentAndStudentManagement/enrollments.model";
// Populated below (subscription and payment course titles).
import "@/models/Courses/course.model";
import "@/models/EnrollmentAndStudentManagement/enrollments.model";
import Payment from "@/models/Payments/payments.model";
import Profile from "@/models/Profile/profile.model";
import RazorpaySubscription from "@/models/Payments/subscription.model";
import ShortLink from "@/models/ShortLink/shortLink.model";
import { isLinkExpiryConfigured, mintForRecipients } from "@/services/WebinarLink/webinarLink.service";
import { atIstClock, formatClock, formatIstDate, istWeekday, parseClock } from "@/services/Funnel/funnelSchedule";
import { isEnrollmentExpired } from "@/utils/enrollmentExpiration";
import { getActiveAccess, joinLinkFor, type ActiveAccess } from "./access";
import logger from "@/utils/logger";
import { periodAdjective, periodWord } from "@/services/Payments/billingInterval";

/**
 * What the WhatsApp assistant can look up or do, as OpenAI tool definitions
 * plus their implementations.
 *
 * The student is ALWAYS the one the server resolved from the sender's phone
 * (ToolContext). No tool takes a student, phone or id from the model, so a
 * message cannot talk the assistant into reading someone else's account.
 *
 * Results are small JSON objects of facts, already in IST and already
 * formatted ("Wed 12 Nov, 9:30 AM"), so the model only has to phrase them.
 */

export interface ToolContext {
    studentId: string;
    phone: string;
    now: Date;
}

export interface ToolOutcome {
    /** Sent back to the model as the tool message. */
    result: Record<string, unknown>;
    /** Asks the caller to hand the conversation to a person. */
    handover?: { reason: string };
    /** Asks the caller to hold a profile change until she replies YES. */
    proposedUpdate?: { due_date?: Date | null; pregnancy_stage?: string | null; trimester?: string | null; summary: string };
}

export const TOOL_DEFINITIONS = [
    {
        type: "function",
        function: {
            name: "get_next_classes",
            description: "Her next classes this week (day, time, course). The join link is included ONLY when our automatic class-link message to her failed or did not go; otherwise it says when the link is sent and it must not be shared.",
            parameters: { type: "object", properties: {}, additionalProperties: false }
        }
    },
    {
        type: "function",
        function: {
            name: "get_weekly_schedule",
            description: "Which days and at what time her batches have classes every week.",
            parameters: { type: "object", properties: {}, additionalProperties: false }
        }
    },
    {
        type: "function",
        function: {
            name: "get_extra_classes",
            description: "Her upcoming extra / special / Saturday classes with date, time and class link.",
            parameters: { type: "object", properties: {}, additionalProperties: false }
        }
    },
    {
        type: "function",
        function: {
            name: "get_subscription",
            description: "Her plan (weekly or monthly): status, amount per debit and how often, next debit date, whether it is set to cancel.",
            parameters: { type: "object", properties: {}, additionalProperties: false }
        }
    },
    {
        type: "function",
        function: {
            name: "get_payment_history",
            description: "Her last few payments: date, amount, status, course.",
            parameters: { type: "object", properties: {}, additionalProperties: false }
        }
    },
    {
        type: "function",
        function: {
            name: "get_profile",
            description: "Her saved pregnancy details: stage, trimester, due date, week, and her courses with access end dates.",
            parameters: { type: "object", properties: {}, additionalProperties: false }
        }
    },
    {
        type: "function",
        function: {
            name: "propose_pregnancy_update",
            description: "Propose changing her due date, pregnancy stage or trimester. Nothing changes until she replies YES; tell her that.",
            parameters: {
                type: "object",
                properties: {
                    due_date: { type: "string", description: "YYYY-MM-DD" },
                    pregnancy_stage: { type: "string", enum: ["Trying to Conceive", "Pregnant", "After Birth"] },
                    trimester: { type: "string", enum: ["1st", "2nd", "3rd"] }
                },
                additionalProperties: false
            }
        }
    },
    {
        type: "function",
        function: {
            name: "check_class_problem",
            description: "Call when she says she did NOT GET her class link, cannot find it, or it has expired, or she is not getting class messages. Not for a class or video that will not play (that is a playback problem). Returns her course access, whether our class-link messages to her were delivered or failed, and what to do next.",
            parameters: { type: "object", properties: {}, additionalProperties: false }
        }
    },
    {
        type: "function",
        function: {
            name: "check_join_problem",
            description: "Call when she cannot watch her scheduled pre-recorded class video: the video is not starting or not playing after clicking the link, the link does not open, or it shows an error or 'link expired'. Returns whether the class video should be available yet, the state of her latest personal link, and the steps to give.",
            parameters: { type: "object", properties: {}, additionalProperties: false }
        }
    },
    {
        type: "function",
        function: {
            name: "handover_to_team",
            description: "Pass the conversation to a person: anything about health, symptoms, medicine or her baby; complaints; refunds; cancelling; or when she asks for a human. Then tell her the team will reply.",
            parameters: {
                type: "object",
                properties: { reason: { type: "string", description: "One short line for the team" } },
                required: ["reason"],
                additionalProperties: false
            }
        }
    }
] as const;

const WEEKDAY = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** "Wed 12 Nov, 9:30 AM" for an instant, in IST. */
export function formatIstMoment(date: Date): string {
    const dayMonth = formatIstDate(date).split(" ");
    const ist = new Date(date.getTime() + 330 * 60_000);
    const hhmm = `${String(ist.getUTCHours()).padStart(2, "0")}:${String(ist.getUTCMinutes()).padStart(2, "0")}`;
    return `${WEEKDAY[istWeekday(date)]} ${dayMonth[0]} ${(dayMonth[1] ?? "").slice(0, 3)}, ${formatClock(hhmm)}`;
}


/**
 * A personal link that stops working after its window, the same kind the class
 * reminders send. Falls back to the raw link only when expiring links are
 * switched off; if they are on but minting fails, no link rather than the raw
 * one (the reminder 30 minutes before still brings it).
 */
async function personalLink(phone: string, url: string | null): Promise<string | null> {
    if (!url) return null;
    if (!isLinkExpiryConfigured()) return url;
    try {
        const minted = await mintForRecipients([phone], url);
        return minted.get(phone)?.url ?? null;
    } catch (error: any) {
        logger.error(`Assistant: expiring link failed: ${error?.message ?? error}`);
        return null;
    }
}

const NO_ACCESS = {
    has_access: false,
    note: "She has no active course right now (it may have ended; check_class_problem says which and when). Do not give any class links. She can rejoin right here by replying *Hi*, or renew from the student portal."
};

type ClassSession = { at: Date; batch: ActiveAccess["batches"][number]; schedule: any };

/** Her classes from now on (a running one included), soonest first, over the next week. */
function upcomingSessions(ctx: ToolContext, access: ActiveAccess): ClassSession[] {
    const sessions: ClassSession[] = [];
    for (const batch of access.batches) {
        for (const schedule of batch.schedules) {
            if (parseClock(schedule.start_time) === null) continue;
            for (let d = 0; d <= 7; d++) {
                const start = atIstClock(ctx.now, d, schedule.start_time);
                if (istWeekday(start) !== schedule.day_of_week) continue;
                const end = atIstClock(ctx.now, d, schedule.end_time || schedule.start_time);
                if (end <= ctx.now) continue;
                sessions.push({ at: start, batch, schedule });
            }
        }
    }
    return sessions.sort((a, b) => a.at.getTime() - b.at.getTime());
}

async function nextClasses(ctx: ToolContext, access: ActiveAccess) {
    if (access.batches.length === 0) return NO_ACCESS;
    const upcoming = upcomingSessions(ctx, access).slice(0, 3);
    if (upcoming.length === 0) return { has_access: true, classes: [], note: "No class in the next 7 days." };

    const first = upcoming[0];
    const gate = await joinLinkGate(ctx, first.at);
    const link = gate.share ? await personalLink(ctx.phone, joinLinkFor(first.batch, first.schedule)) : null;
    return {
        has_access: true,
        classes: upcoming.map((s, i) => ({
            when: formatIstMoment(s.at),
            course: s.batch.courseTitle,
            batch: s.batch.title,
            in_progress: s.at <= ctx.now,
            ...(i === 0 && link ? { join_link: link } : {})
        })),
        link_note: gate.note
    };
}

function weeklySchedule(access: ActiveAccess) {
    if (access.batches.length === 0) return NO_ACCESS;
    return {
        has_access: true,
        batches: access.batches.map((b) => ({
            course: b.courseTitle,
            batch: b.title,
            sessions: [...b.schedules]
                .sort((x, y) => ((x.day_of_week + 6) % 7) - ((y.day_of_week + 6) % 7))
                .map((s) => `${WEEKDAY[s.day_of_week]} ${formatClock(s.start_time)}`)
        }))
    };
}

async function extraClasses(ctx: ToolContext, access: ActiveAccess) {
    if (access.courses.length === 0) return NO_ACCESS;
    const startOfToday = atIstClock(ctx.now, 0, "00:00");
    const rows: any[] = await ExtraClass.find({ student_id: ctx.studentId, date: { $gte: startOfToday } })
        .select("date start_time end_time zoom_join_url zoom_meeting_password class_type")
        .sort({ date: 1, start_time: 1 }).limit(5).lean();
    const upcoming = rows
        .map((r) => ({ r, at: atIstClock(new Date(r.date), 0, r.start_time || "00:00"), end: atIstClock(new Date(r.date), 0, r.end_time || r.start_time || "23:59") }))
        .filter((x) => x.end > ctx.now)
        .slice(0, 3);
    const out = [];
    const gate = upcoming.length ? await joinLinkGate(ctx, upcoming[0].at) : null;
    for (const [i, x] of upcoming.entries()) {
        const link = i === 0 && gate?.share ? await personalLink(ctx.phone, x.r.zoom_join_url || null) : null;
        out.push({
            when: formatIstMoment(x.at),
            ...(link ? { join_link: link } : {}),
            ...(link && x.r.zoom_meeting_password ? { password: x.r.zoom_meeting_password } : {})
        });
    }
    return {
        has_access: true, extra_classes: out,
        note: out.length === 0 ? "No extra class scheduled for her." : gate?.note
    };
}

/** Razorpay's mandate states, in words she would use. */
const PLAN_STATUS: Record<string, string> = {
    created: "not started (payment not completed)",
    authenticated: "active: first recurring payment not taken yet",
    active: "active",
    pending: "payment pending: the bank is retrying",
    halted: "stopped: payments failed",
    paused: "paused",
    cancelled: "cancelled",
    completed: "completed",
    expired: "expired"
};

async function subscription(ctx: ToolContext) {
    const subs: any[] = await RazorpaySubscription.find({ student_id: ctx.studentId })
        .select("course_id state recurring_amount_paise billing_interval charge_at current_end cancel_at_cycle_end last_failure_description")
        .populate({ path: "course_id", select: "title" })
        .sort({ createdAt: -1 }).limit(3).lean();
    return {
        plans: subs.map((s) => ({
            course: s.course_id?.title ?? null,
            status: PLAN_STATUS[s.state] ?? s.state,
            amount_per_debit: s.recurring_amount_paise ? `₹${(s.recurring_amount_paise / 100).toLocaleString("en-IN")}` : null,
            debited_every: periodWord(s.billing_interval),
            next_debit_date: s.charge_at && !["cancelled", "completed", "expired"].includes(s.state) ? formatIstDate(new Date(s.charge_at)) : null,
            set_to_cancel: !!s.cancel_at_cycle_end,
            last_payment_problem: s.last_failure_description || null
        })),
        note: subs.length === 0 ? "No plan on her account." : "To cancel or change the plan she must use the student portal or the team (handover)."
    };
}

async function paymentHistory(ctx: ToolContext) {
    const rows: any[] = await Payment.find({ student_id: ctx.studentId })
        .select("amount currency status createdAt enrollment_id")
        .populate({ path: "enrollment_id", select: "course_id", populate: { path: "course_id", select: "title" } })
        .sort({ createdAt: -1 }).limit(5).lean();
    return {
        payments: rows.map((p) => ({
            date: p.createdAt ? formatIstDate(new Date(p.createdAt)) : null,
            amount: `${p.currency === "INR" ? "₹" : `${p.currency} `}${Number(p.amount).toLocaleString("en-IN")}`,
            status: p.status,
            course: p.enrollment_id?.course_id?.title ?? null
        }))
    };
}

async function profile(ctx: ToolContext, access: ActiveAccess) {
    const p: any = await Profile.findById(ctx.studentId)
        .select("first_name pregnancy_stage trimester due_date current_pregnancy_week").lean();
    return {
        name: p?.first_name ?? null,
        pregnancy_stage: p?.pregnancy_stage ?? null,
        trimester: p?.trimester ?? null,
        due_date: p?.due_date ? formatIstDate(new Date(p.due_date)) : null,
        pregnancy_week: p?.current_pregnancy_week ?? null,
        active_courses: access.courses.map((c) => ({ course: c.title, access_until: c.expireDate ? formatIstDate(c.expireDate) : null }))
    };
}

/** The templates that carry a class link (reminders 30 and 15 minutes before class, webinar and trial-week classes). */
function classLinkTemplates(): Set<string> {
    return new Set([env.msg91WaReminderTemplate, env.msg91WaWebinarTemplate, env.msg91WaWebinarMultiTemplate, env.msg91WaTrialTemplate]
        .filter((t): t is string => Boolean(t)));
}

const DIAGNOSE_DAYS = 3;
const MINUTE = 60 * 1000;
/** The first class-link message for a class goes 30 minutes before it (the cron runs every 5 minutes). */
const FIRST_LINK_BEFORE_MS = 30 * MINUTE;
/** Messages from this long before a class belong to it. */
const CLASS_WINDOW_BEFORE_MS = 40 * MINUTE;
/** By this long before the start, a missing message means the reminders did not go. */
const LINK_OVERDUE_BEFORE_MS = 20 * MINUTE;

/** Our class-link messages to her since `since`, newest first. */
async function classLinkSends(ctx: ToolContext, since: Date): Promise<any[]> {
    const last10 = ctx.phone.replace(/\D/g, "").slice(-10);
    if (last10.length !== 10) return [];
    const templates = classLinkTemplates();
    const sends: any[] = await WhatsappLog.find({ phone: { $regex: `${last10}$` }, createdAt: { $gte: since } })
        .select("template success error createdAt").sort({ createdAt: -1 }).limit(50).lean();
    return sends.filter((m) => m.template && templates.has(m.template));
}

type LinkStatus = "not_due" | "sending" | "delivered" | "failed" | "missing";

/**
 * Where the class-link message for one class stands, and whether the
 * assistant may share the link: only when that message failed, or the class
 * is close and nothing reached her. Messages for earlier classes don't count.
 */
async function joinLinkGate(ctx: ToolContext, classStart: Date): Promise<{ share: boolean; status: LinkStatus; note: string }> {
    const when = formatIstMoment(classStart);
    const firstDue = new Date(classStart.getTime() - FIRST_LINK_BEFORE_MS);
    if (ctx.now < firstDue) {
        return {
            share: false, status: "not_due",
            note: `Do NOT share a link: the link for her class at ${when} has not been sent yet because it is not due. ` +
                `It comes here on WhatsApp at about ${formatIstMoment(firstDue)} (30 minutes before) and again 15 minutes before. Tell her that; nothing is wrong.`
        };
    }
    const sends = await classLinkSends(ctx, new Date(classStart.getTime() - CLASS_WINDOW_BEFORE_MS));
    const delivered = sends.find((m) => m.success);
    const failed = sends.find((m) => !m.success);
    if (failed && (!delivered || new Date(failed.createdAt) > new Date(delivered.createdAt))) {
        return { share: true, status: "failed", note: `Our class-link message for the ${when} class failed at ${formatIstMoment(new Date(failed.createdAt))}, so the link is given here.` };
    }
    if (delivered) {
        return {
            share: false, status: "delivered",
            note: `Do NOT share the link: the class-link message for the ${when} class was delivered to her on WhatsApp at ${formatIstMoment(new Date(delivered.createdAt))}. ` +
                `If she says she did not get it, tell her it was sent in this chat then, and ask her to contact support on ${env.funnelSupportPhone} (call or WhatsApp).`
        };
    }
    if (classStart.getTime() - ctx.now.getTime() <= LINK_OVERDUE_BEFORE_MS) {
        return { share: true, status: "missing", note: `No class-link message reached her for the ${when} class, so the link is given here.` };
    }
    return { share: false, status: "sending", note: `Do NOT share a link: the link for the ${when} class is being sent right now (30 minutes before). Ask her to check this chat in a few minutes.` };
}

/**
 * Why her class links might not be reaching her, worked out from her account
 * and from our own send log, with what the assistant should do about each.
 */
async function classProblem(ctx: ToolContext, access: ActiveAccess) {
    const findings: string[] = [];
    const enrollments: any[] = await Enrollment.find({ student_id: ctx.studentId })
        .select("course_id payment_status status expire_date")
        .populate({ path: "course_id", select: "title" })
        .lean();
    const courses = enrollments.filter((e) => e.course_id).map((e) => {
        const title = e.course_id.title;
        const ends = e.expire_date ? formatIstDate(new Date(e.expire_date)) : null;
        let status: string;
        if (e.payment_status !== "paid") status = "payment not completed";
        else if (isEnrollmentExpired(e)) status = `ended${ends ? ` on ${ends}` : ""}`;
        else if (e.status === "inactive") status = "paused (inactive)";
        else status = `active${ends ? ` until ${ends}` : ""}`;
        return { course: title, status };
    });

    if (courses.length === 0) {
        findings.push("No course is linked to this phone number. She may have joined with another number: hand over to the team.");
    } else if (access.courses.length === 0) {
        findings.push("She has no active course (ended, paused or not paid), so no class links are sent. Tell her which course ended and when; she can renew from the student portal. If she says she has paid, hand over.");
    }
    for (const course of access.courses) {
        if (!access.batches.some((b) => b.courseId === course.courseId)) {
            findings.push(`She is not in a running batch for "${course.title}", so no class links are sent for it. Hand over so the team adds her to a batch.`);
        }
    }

    const subs: any[] = await RazorpaySubscription.find({ student_id: ctx.studentId, state: { $in: ["pending", "halted"] } })
        .select("state last_failure_description billing_interval").lean();
    for (const sub of subs) {
        findings.push(`Her ${periodAdjective(sub.billing_interval)} UPI payment ${sub.state === "halted" ? "has stopped after failing" : "failed and is being retried"}${sub.last_failure_description ? ` (${sub.last_failure_description})` : ""}. Her classes may stop; ask her to check the Autopay in her UPI app, or hand over.`);
    }

    const classSends = (await classLinkSends(ctx, new Date(ctx.now.getTime() - DIAGNOSE_DAYS * 864e5))).slice(0, 6);
    let nextClass: { when: string; link_status: LinkStatus } | null = null;
    if (access.batches.length > 0) {
        const next = upcomingSessions(ctx, access)[0];
        if (next) {
            const gate = await joinLinkGate(ctx, next.at);
            nextClass = { when: formatIstMoment(next.at), link_status: gate.status };
            const label = next.at <= ctx.now ? `Her class that started at ${nextClass.when}` : `Her next class is at ${nextClass.when}`;
            if (gate.status === "not_due") {
                findings.push(`${label}. ${gate.note} If she is asking about this class, answer only that.`);
            } else if (gate.share) {
                findings.push(`${label}. ${gate.note} Give her the link with get_next_classes (it will include it), and hand over so the team checks why our WhatsApp messages are not reaching her.`);
            } else {
                findings.push(`${label}. ${gate.note}`);
            }

            // An earlier class (e.g. "yesterday I didn't get the link"): its own messages.
            const earlier = classSends.find((m) => new Date(m.createdAt) < new Date(next.at.getTime() - CLASS_WINDOW_BEFORE_MS));
            if (earlier) {
                findings.push(earlier.success
                    ? `Only if she means an EARLIER class: the last class-link message before this one was delivered at ${formatIstMoment(new Date(earlier.createdAt))}. Tell her it was sent then; if she did not get it, ask her to contact support on ${env.funnelSupportPhone}.`
                    : `Only if she means an EARLIER class: the class-link message at ${formatIstMoment(new Date(earlier.createdAt))} FAILED. Apologise, give her the support number ${env.funnelSupportPhone}, and hand over so the team checks.`);
            }
        } else {
            findings.push("She has no class in the next 7 days, so no class link is due.");
        }
    }

    return {
        courses,
        next_class: nextClass,
        findings,
        class_link_messages: classSends.map((m) => ({
            sent_at: formatIstMoment(new Date(m.createdAt)),
            delivered_to_whatsapp: !!m.success
        })),
        how_links_work: [
            "Her class video link is sent automatically on WhatsApp 30 minutes and 15 minutes before every scheduled class. The assistant shares a link only if that message failed.",
            ...(isLinkExpiryConfigured()
                ? [`Each link is personal and stops working ${env.linkTtlHours} hours after it is sent, so an old link shows "link expired": she should use the newest class message, which is sent before every scheduled class.`]
                : []),
            "Classes are pre-recorded videos released on a schedule, not live webinars.",
            "A link that does not open or a class video that will not play: that is a playback/link problem, see check_join_problem."
        ]
    };
}

/**
 * Why her scheduled class video will not start for her: too early (the video
 * opens at the scheduled time), an old link that has expired, or our class-link
 * message failing; and the steps for opening the class page.
 */
async function joinProblem(ctx: ToolContext, access: ActiveAccess) {
    if (access.batches.length === 0) return NO_ACCESS;
    const findings: string[] = [];
    const current = upcomingSessions(ctx, access)[0];
    if (current) {
        const when = formatIstMoment(current.at);
        const minutes = Math.round((current.at.getTime() - ctx.now.getTime()) / MINUTE);
        if (minutes > 0) {
            findings.push(`Her next class video is scheduled for ${when} and is not available yet (${minutes >= 60 ? `about ${Math.round(minutes / 60)} hour(s)` : `${minutes} minutes`} to go). ` +
                "The pre-recorded class opens at the scheduled time; before that the class page can show a waiting screen. Tell her to open the newest class link at the class time.");
        } else {
            findings.push(`Her scheduled class video started at ${when} and should be available now.`);
        }
        const gate = await joinLinkGate(ctx, current.at);
        if (gate.share) findings.push(`${gate.note} Give her the link with get_next_classes (it will include it).`);
    } else {
        findings.push("She has no class in the next 7 days.");
    }

    const last10 = ctx.phone.replace(/\D/g, "").slice(-10);
    const latest: any = last10.length === 10
        ? await ShortLink.findOne({ phone: { $regex: `${last10}$` } }).sort({ createdAt: -1 })
            .select("createdAt expires_at click_count last_clicked_at").lean()
        : null;
    let latestLink: Record<string, unknown> | null = null;
    if (latest) {
        const expired = new Date(latest.expires_at) <= ctx.now;
        latestLink = {
            sent_at: formatIstMoment(new Date(latest.createdAt)),
            works_until: formatIstMoment(new Date(latest.expires_at)),
            expired,
            times_opened: latest.click_count ?? 0
        };
        if (expired) {
            findings.push(`Her newest personal link expired at ${formatIstMoment(new Date(latest.expires_at))}, so opening an old link shows "This link has expired". A new link comes in the class message 30 and 15 minutes before her next scheduled class.`);
        }
    }

    return {
        findings,
        latest_personal_link: latestLink,
        steps_to_give: [
            "Use the link from the newest class message (sent 30 and 15 minutes before the scheduled class). Older links stop working.",
            "Open it in Chrome (or Safari on iPhone): in WhatsApp tap the ⋮ menu and choose \"Open in browser\".",
            "The link opens the class video page: enter your name and email if asked and tap the button to watch.",
            "Before the scheduled time it may show a waiting screen; the pre-recorded class video opens at the class time. Keep the page open, or refresh at the start time.",
            "Check the internet: switch between Wi-Fi and mobile data, and turn the volume up."
        ],
        if_still_not_working: `Ask her to call or WhatsApp support on ${env.funnelSupportPhone}.`
    };
}

const STAGES = new Set(["Trying to Conceive", "Pregnant", "After Birth"]);
const TRIMESTERS = new Set(["1st", "2nd", "3rd"]);

function proposeUpdate(args: any, now: Date): ToolOutcome {
    const update: NonNullable<ToolOutcome["proposedUpdate"]> = { summary: "" };
    const parts: string[] = [];
    if (args?.due_date) {
        const due = /^\d{4}-\d{2}-\d{2}$/.test(args.due_date) ? new Date(`${args.due_date}T00:00:00+05:30`) : null;
        const earliest = new Date(now.getTime() - 60 * 864e5);
        const latest = new Date(now.getTime() + 300 * 864e5);
        if (!due || Number.isNaN(due.getTime()) || due < earliest || due > latest) {
            return { result: { ok: false, error: "That due date does not look right. Ask her to send it as day month year." } };
        }
        update.due_date = due;
        parts.push(`due date to ${formatIstDate(due)}`);
    }
    if (args?.pregnancy_stage) {
        if (!STAGES.has(args.pregnancy_stage)) return { result: { ok: false, error: "Unknown pregnancy stage." } };
        update.pregnancy_stage = args.pregnancy_stage;
        parts.push(`stage to ${args.pregnancy_stage}`);
    }
    if (args?.trimester) {
        if (!TRIMESTERS.has(args.trimester)) return { result: { ok: false, error: "Unknown trimester." } };
        update.trimester = args.trimester;
        parts.push(`trimester to ${args.trimester}`);
    }
    if (parts.length === 0) return { result: { ok: false, error: "Nothing to change." } };
    update.summary = parts.join(", ");
    return {
        result: { ok: true, waiting_for_yes: true, change: update.summary, note: "Ask her to reply YES to confirm. Nothing is saved until then." },
        proposedUpdate: update
    };
}

/** Runs one tool call. Never throws: a failure becomes a result the model can explain. */
export async function runTool(name: string, rawArgs: string | undefined, ctx: ToolContext): Promise<ToolOutcome> {
    let args: any = {};
    try { args = rawArgs ? JSON.parse(rawArgs) : {}; } catch { args = {}; }
    try {
        switch (name) {
            case "get_next_classes": return { result: await nextClasses(ctx, await getActiveAccess(ctx.studentId, ctx.now)) };
            case "get_weekly_schedule": return { result: weeklySchedule(await getActiveAccess(ctx.studentId, ctx.now)) };
            case "check_join_problem": return { result: await joinProblem(ctx, await getActiveAccess(ctx.studentId, ctx.now)) };
            case "get_extra_classes": return { result: await extraClasses(ctx, await getActiveAccess(ctx.studentId, ctx.now)) };
            case "get_subscription": return { result: await subscription(ctx) };
            case "get_payment_history": return { result: await paymentHistory(ctx) };
            case "get_profile": return { result: await profile(ctx, await getActiveAccess(ctx.studentId, ctx.now)) };
            case "check_class_problem": return { result: await classProblem(ctx, await getActiveAccess(ctx.studentId, ctx.now)) };
            case "propose_pregnancy_update": return proposeUpdate(args, ctx.now);
            case "handover_to_team": {
                const reason = String(args?.reason ?? "asked for a person").slice(0, 300);
                return { result: { ok: true, note: "The team has been told and will reply here. Tell her that, briefly." }, handover: { reason } };
            }
            default: return { result: { ok: false, error: `Unknown tool ${name}` } };
        }
    } catch (error: any) {
        logger.error(`Assistant tool ${name} failed: ${error?.message ?? error}`);
        return { result: { ok: false, error: "Could not look that up right now." } };
    }
}
