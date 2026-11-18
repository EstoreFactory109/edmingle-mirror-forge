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
import RecordingRepository from "@/repository/Recording/recording.repository";
import { isLinkExpiryConfigured, mintForRecipients } from "@/services/WebinarLink/webinarLink.service";
import { atIstClock, formatClock, formatIstDate, istWeekday, parseClock } from "@/services/Funnel/funnelSchedule";
import { isEnrollmentExpired } from "@/utils/enrollmentExpiration";
import { getActiveAccess, joinLinkFor, type ActiveAccess } from "./access";
import logger from "@/utils/logger";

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
            description: "Her next classes this week (day, time, course) and the join link for the very next one.",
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
            name: "get_recordings",
            description: "Class recordings she can still watch, newest first, with link and password. Pass on_date to get one day's recording.",
            parameters: {
                type: "object",
                properties: { on_date: { type: "string", description: "YYYY-MM-DD in IST, e.g. for 'yesterday's class'" } },
                additionalProperties: false
            }
        }
    },
    {
        type: "function",
        function: {
            name: "get_extra_classes",
            description: "Her upcoming extra / special / Saturday live classes with date, time and join link.",
            parameters: { type: "object", properties: {}, additionalProperties: false }
        }
    },
    {
        type: "function",
        function: {
            name: "get_subscription",
            description: "Her monthly plan: status, monthly amount, next debit date, whether it is set to cancel.",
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
            description: "Call FIRST for any problem with her classes: she did not get the class link, the link expired or does not open, she cannot join or watch a class or recording. Returns her course access, whether our class-link messages to her were sent or failed, the link rules, and what to do next.",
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

const istDateKey = (date: Date): string => new Date(date.getTime() + 330 * 60_000).toISOString().slice(0, 10);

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

async function nextClasses(ctx: ToolContext, access: ActiveAccess) {
    if (access.batches.length === 0) return NO_ACCESS;
    const sessions: { at: Date; batch: (typeof access.batches)[number]; schedule: any }[] = [];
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
    sessions.sort((a, b) => a.at.getTime() - b.at.getTime());
    const upcoming = sessions.slice(0, 3);
    if (upcoming.length === 0) return { has_access: true, classes: [], note: "No class in the next 7 days." };

    const first = upcoming[0];
    const link = await personalLink(ctx.phone, joinLinkFor(first.batch, first.schedule));
    return {
        has_access: true,
        classes: upcoming.map((s, i) => ({
            when: formatIstMoment(s.at),
            course: s.batch.courseTitle,
            batch: s.batch.title,
            in_progress: s.at <= ctx.now,
            ...(i === 0 ? { join_link: link ?? "not available yet — it is sent on WhatsApp 30 minutes before class" } : {})
        }))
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

async function recordings(ctx: ToolContext, access: ActiveAccess, onDate?: string) {
    if (access.batches.length === 0) return NO_ACCESS;
    const allowed = new Set(access.batches.map((b) => b._id));
    const res: any = await new RecordingRepository().getStudentRecordings(ctx.studentId, 1, 200);
    let list: any[] = (res?.data?.recordings ?? []).filter((r: any) => allowed.has(String(r.batchId)));
    if (onDate && /^\d{4}-\d{2}-\d{2}$/.test(onDate)) {
        list = list.filter((r) => r.recordedAt && istDateKey(new Date(r.recordedAt)) === onDate);
    }
    return {
        has_access: true,
        recordings: list.slice(0, 3).map((r) => ({
            recorded: r.recordedAt ? formatIstMoment(new Date(r.recordedAt)) : null,
            course: r.courseName,
            link: r.recordingLink,
            password: r.meetingPassword || null,
            available_until: r.expiresAt ? formatIstMoment(new Date(r.expiresAt)) : null
        })),
        note: list.length === 0 ? "No recording found. Recordings are kept for a limited time after class." : undefined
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
    for (const [i, x] of upcoming.entries()) {
        out.push({
            when: formatIstMoment(x.at),
            ...(i === 0 ? { join_link: (await personalLink(ctx.phone, x.r.zoom_join_url || null)) ?? "sent on WhatsApp before the class" } : {}),
            ...(i === 0 && x.r.zoom_meeting_password ? { password: x.r.zoom_meeting_password } : {})
        });
    }
    return { has_access: true, extra_classes: out, note: out.length === 0 ? "No extra class scheduled for her." : undefined };
}

/** Razorpay's mandate states, in words she would use. */
const PLAN_STATUS: Record<string, string> = {
    created: "not started (payment not completed)",
    authenticated: "active: first monthly payment not taken yet",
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
        .select("course_id state recurring_amount_paise charge_at current_end cancel_at_cycle_end last_failure_description")
        .populate({ path: "course_id", select: "title" })
        .sort({ createdAt: -1 }).limit(3).lean();
    return {
        plans: subs.map((s) => ({
            course: s.course_id?.title ?? null,
            status: PLAN_STATUS[s.state] ?? s.state,
            monthly_amount: s.recurring_amount_paise ? `₹${(s.recurring_amount_paise / 100).toLocaleString("en-IN")}` : null,
            next_debit_date: s.charge_at && !["cancelled", "completed", "expired"].includes(s.state) ? formatIstDate(new Date(s.charge_at)) : null,
            set_to_cancel: !!s.cancel_at_cycle_end,
            last_payment_problem: s.last_failure_description || null
        })),
        note: subs.length === 0 ? "No monthly plan on her account." : "To cancel or change the plan she must use the student portal or the team (handover)."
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
        .select("state last_failure_description").lean();
    for (const sub of subs) {
        findings.push(`Her monthly UPI payment ${sub.state === "halted" ? "has stopped after failing" : "failed and is being retried"}${sub.last_failure_description ? ` (${sub.last_failure_description})` : ""}. Her classes may stop; ask her to check the Autopay in her UPI app, or hand over.`);
    }

    const last10 = ctx.phone.replace(/\D/g, "").slice(-10);
    const templates = classLinkTemplates();
    const since = new Date(ctx.now.getTime() - DIAGNOSE_DAYS * 864e5);
    const sends: any[] = last10.length === 10
        ? await WhatsappLog.find({ phone: { $regex: `${last10}$` }, createdAt: { $gte: since } })
            .select("template success error createdAt").sort({ createdAt: -1 }).limit(30).lean()
        : [];
    const classSends = sends.filter((m) => m.template && templates.has(m.template)).slice(0, 6);
    const failed = classSends.filter((m) => !m.success);
    if (access.batches.length > 0) {
        if (failed.length > 0) {
            findings.push(`Our class-link message to her FAILED at ${formatIstMoment(new Date(failed[0].createdAt))}. Give her the link now with get_next_classes, and hand over so the team checks why WhatsApp messages are not reaching her.`);
        } else if (classSends.length > 0) {
            findings.push(`Class-link messages were sent to her successfully (last at ${formatIstMoment(new Date(classSends[0].createdAt))}). Ask her to look in this WhatsApp chat, and give her a fresh link with get_next_classes.`);
        } else {
            findings.push(`No class-link message went to her in the last ${DIAGNOSE_DAYS} days. Give her the link with get_next_classes; if she missed a class because of this, hand over so the team checks.`);
        }
    }

    return {
        courses,
        findings,
        class_link_messages: classSends.map((m) => ({
            sent_at: formatIstMoment(new Date(m.createdAt)),
            delivered_to_whatsapp: !!m.success
        })),
        how_links_work: [
            "Her class link is sent on WhatsApp 30 minutes and 15 minutes before every class.",
            isLinkExpiryConfigured()
                ? `Each link is personal and stops working ${env.linkTtlHours} hours after it is sent, so an old link shows "link expired". get_next_classes gives her a fresh link for the next class.`
                : "get_next_classes gives her the link for the next class.",
            "Missed classes: get_recordings gives the recording link, its password and until when it can be watched.",
            "A link that does not open: open it in Chrome (or Safari on iPhone) instead of inside WhatsApp, check the internet connection, and try again a few minutes before the class starts."
        ]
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
            case "get_recordings": return { result: await recordings(ctx, await getActiveAccess(ctx.studentId, ctx.now), args?.on_date) };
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
