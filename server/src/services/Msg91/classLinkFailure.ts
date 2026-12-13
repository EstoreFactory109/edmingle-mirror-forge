import { env } from "@/config/configurations";
import WhatsappLog, { type IWhatsappLog } from "@/models/AuditLog/whatsappLog.model";
import { sendMsg91WaTemplate, sendMsg91WaText } from "@/services/Msg91/sendMsg91Otp.service";
import { withRetryContext, type ClassLinkContext } from "@/services/Msg91/sendContext";
import logger from "@/utils/logger";

/**
 * What happens when a class-link WhatsApp fails.
 *
 * A failure that a retry can fix (WhatsApp busy, a network blip) is re-sent up
 * to 3 times. Anything else, or a failure that outlasts the retries, goes to
 * the support team on WhatsApp in plain words, with everything they need to
 * send the link by hand.
 *
 * Who retries depends on how it failed:
 * - MSG91 refused the FIRST send outright: the class-link senders already try
 *   again on their next tick (batch reminders every 5 min, webinar schedules
 *   every 15), so we only watch, and alert support if those tries never work.
 * - Anything else (WhatsApp failed it later, or one of OUR retries was refused):
 *   nobody else will try, so we re-send.
 */

export const MAX_RETRIES = 3;
/** Wait before retry 1, 2, 3, counted from the failure. Short: class is soon. */
export const RETRY_DELAYS_MS = [2, 5, 10].map((m) => m * 60_000);
/** How long the senders get to fix a refused first send before support hears. */
export const CALLER_RETRY_GRACE_MS = 30 * 60_000;
/** Repeat sends of one link to one student closer than this are one class. */
export const SAME_CLASS_WINDOW_MS = 12 * 60 * 60_000;
const MAX_ALERT_ATTEMPTS = 3;
const ALERT_RETRY_MS = 15 * 60_000;

/** Meta codes for "try again later": rate limits and temporary WhatsApp errors. */
const RETRYABLE_CODES = new Set(["130429", "131048", "131056", "131000", "131016", "131049", "network"]);

export function isRetryable(code: string | null | undefined, reason: string | null | undefined): boolean {
    const c = String(code ?? "");
    if (RETRYABLE_CODES.has(c)) return true;
    if (/^http_5\d\d$/.test(c)) return true;
    return /timeout|timed out|ECONNRESET|ECONNREFUSED|ETIMEDOUT|socket hang up|temporar|try again|rate limit|throttl/i
        .test(String(reason ?? ""));
}

/**
 * Why it failed, for the support team: no codes, no jargon. "She" because the
 * students are expecting mothers.
 */
export function toSimpleReason(code: string | null | undefined, reason: string | null | undefined): string {
    const c = String(code ?? "");
    const r = String(reason ?? "").toLowerCase();
    if (c === "131026" || /undeliverable|not.*on whatsapp|not a whatsapp|incapable/.test(r)) {
        return "this number is not on WhatsApp, or her WhatsApp app is very old";
    }
    if (c === "131050" || /stop.*marketing|opted out|blocked/.test(r)) {
        return "she has stopped or blocked messages from our WhatsApp number";
    }
    if (c === "131049" || /ecosystem|healthy/.test(r)) {
        return "WhatsApp held back the message for now to avoid too many messages to her";
    }
    if (["130429", "131048", "131056"].includes(c) || /rate limit|throttl|spam/.test(r)) {
        return "too many messages went out at the same time and WhatsApp asked us to slow down";
    }
    if (c === "131000" || c === "131016" || /^http_5\d\d$/.test(c) || /service unavailable|something went wrong/.test(r)) {
        return "WhatsApp had a temporary problem on their side";
    }
    if (c === "network" || /timeout|timed out|econn|socket/.test(r)) {
        return "our system could not reach WhatsApp (internet/network problem)";
    }
    if (/^132\d{3}$/.test(c) || /template|parameter/.test(r)) {
        return "our message format has a problem (the tech team needs to fix it)";
    }
    if (/balance|credit|insufficient|wallet/.test(r)) {
        return "our WhatsApp sending balance has run out";
    }
    if (c === "invalid_phone" || /invalid.*(number|phone)/.test(r)) {
        return "the phone number saved for her is not a valid WhatsApp number";
    }
    if (c === "not_configured") {
        return "WhatsApp sending is not set up correctly on our system (the tech team needs to fix it)";
    }
    return "WhatsApp could not deliver the message";
}

export type FailureDecision =
    | { action: "superseded" }
    | { action: "already_alerted" }
    | { action: "wait"; until: Date }
    | { action: "retry" }
    | { action: "alert"; reason: string };

export interface FailureFacts {
    /** A later send of the same link to the same student exists. */
    hasLaterSend: boolean;
    /** Support was already told about this link for this student. */
    alreadyAlerted: boolean;
    /** Failed sends of this link to this student in the same class window. */
    failedSendsForClass: number;
    now: Date;
}

/** What to do with one failed class-link row. Pure, so it is unit-tested. */
export function decideFailure(row: Pick<IWhatsappLog, "attempt" | "rejected_on_send" | "failure_code" | "failure_reason" | "status_at" | "createdAt" | "context">, facts: FailureFacts): FailureDecision {
    if (facts.hasLaterSend) return { action: "superseded" };
    if (facts.alreadyAlerted) return { action: "already_alerted" };

    const attempt = row.attempt ?? 1;
    const simple = toSimpleReason(row.failure_code, row.failure_reason);
    if (!isRetryable(row.failure_code, row.failure_reason)) return { action: "alert", reason: simple };

    const now = facts.now.getTime();
    const startAt = row.context?.class_start_at ? new Date(row.context.class_start_at).getTime() : null;
    const classStarted = startAt !== null && now >= startAt;
    const keptFailing = `WhatsApp kept failing after several tries (${simple})`;

    // The sender owns retrying a refused first send. Alert only once it has
    // clearly given up: the class started, it tried 4 times, or half an hour passed.
    if (row.rejected_on_send && attempt === 1) {
        const createdAt = new Date(row.createdAt ?? facts.now).getTime();
        if (classStarted || facts.failedSendsForClass > MAX_RETRIES || now - createdAt >= CALLER_RETRY_GRACE_MS) {
            return { action: "alert", reason: keptFailing };
        }
        const until = Math.min(createdAt + CALLER_RETRY_GRACE_MS, startAt ?? Infinity);
        return { action: "wait", until: new Date(until) };
    }

    if (attempt > MAX_RETRIES) return { action: "alert", reason: `WhatsApp kept failing after ${MAX_RETRIES} tries (${simple})` };
    if (classStarted) return { action: "alert", reason: `${keptFailing}, and the class has now started` };

    const failedAt = new Date(row.status_at ?? row.createdAt ?? facts.now).getTime();
    const due = failedAt + RETRY_DELAYS_MS[attempt - 1];
    if (now < due) return { action: "wait", until: new Date(due) };
    return { action: "retry" };
}

/** Meta refuses template variables with new lines, tabs or long runs of spaces. */
const oneLine = (value: string | null | undefined, fallback = "-") =>
    (String(value ?? "").replace(/[\r\n\t]+/g, " ").replace(/ {2,}/g, " ").trim() || fallback).slice(0, 900);

const displayPhone = (phone: string) => {
    const d = phone.replace(/\D/g, "");
    return d.length === 12 && d.startsWith("91") ? `+91 ${d.slice(2, 7)} ${d.slice(7)}` : `+${d}`;
};

export interface SupportAlert {
    studentName: string;
    phone: string;
    course: string;
    classTime: string;
    link: string;
    reason: string;
}

export function buildSupportAlert(phone: string, context: ClassLinkContext, reason: string): SupportAlert {
    return {
        studentName: oneLine(context.student_name, "Name not saved"),
        phone: displayPhone(phone),
        course: oneLine([context.course, context.batch].filter(Boolean).join(" - ")),
        classTime: oneLine(context.class_time),
        link: oneLine(context.link),
        reason: oneLine(reason)
    };
}

/** The plain-text version (used when the alert template is not set up yet). */
export function supportAlertText(a: SupportAlert): string {
    return [
        "⚠️ Class link NOT delivered",
        "",
        `Student: ${a.studentName}`,
        `WhatsApp number: ${a.phone}`,
        `Course: ${a.course}`,
        `Class time: ${a.classTime}`,
        `Link: ${a.link}`,
        "",
        `Please send this link manually to the student on WhatsApp, because the automatic WhatsApp message could not be sent. Reason: ${a.reason}.`
    ].join("\n");
}

/** Sends the alert to the support number. Whether it went out. */
async function sendSupportAlert(alert: SupportAlert): Promise<boolean> {
    const to = env.supportAlertWhatsapp;
    if (env.msg91WaClassLinkFailedTemplate) {
        const result = await sendMsg91WaTemplate(to, env.msg91WaClassLinkFailedTemplate, {
            bodyValues: [alert.studentName, alert.phone, alert.course, alert.classTime, alert.link, alert.reason]
        });
        if (result.success) return true;
        logger.error("Class-link support alert: the template send failed — trying plain text");
    } else {
        logger.warn("MSG91_WA_CLASS_LINK_FAILED_TEMPLATE is not set — sending the support alert as plain text (works only if support messaged us in the last 24 hours)");
    }
    const text = await sendMsg91WaText(to, supportAlertText(alert));
    return text.success;
}

type LogDoc = IWhatsappLog & { _id: any };

async function factsFor(row: LogDoc, now: Date): Promise<FailureFacts> {
    const ctx = row.context as ClassLinkContext;
    const createdAt = new Date(row.createdAt ?? now);
    const sameClass = {
        "context.kind": "class_link",
        "context.phone_key": ctx.phone_key,
        "context.link": ctx.link,
        createdAt: { $gte: new Date(createdAt.getTime() - SAME_CLASS_WINDOW_MS) }
    };
    const [later, alerted, failed] = await Promise.all([
        WhatsappLog.exists({ ...sameClass, _id: { $ne: row._id }, createdAt: { $gt: createdAt } }),
        WhatsappLog.exists({ ...sameClass, support_alerted_at: { $ne: null } }),
        WhatsappLog.countDocuments({ ...sameClass, status: "failed" })
    ]);
    return { hasLaterSend: Boolean(later), alreadyAlerted: Boolean(alerted), failedSendsForClass: failed, now };
}

/** Re-sends the exact stored message, linked to the first attempt. */
async function retry(row: LogDoc) {
    const payload = row.payload;
    if (!payload?.template) throw new Error("no stored payload to retry");
    const attempt = (row.attempt ?? 1) + 1;
    logger.info(`Class-link retry (attempt ${attempt}) → ${row.phone} (${row.failure_code ?? "no code"})`);
    return withRetryContext(row.context as ClassLinkContext, row.phone, { attempt, retryOf: String(row.retry_of ?? row._id) }, () =>
        sendMsg91WaTemplate(row.phone, payload.template, payload.options)
    );
}

/**
 * Whether a log row can be re-sent by hand: any class link whose message is
 * stored, whatever its status. "Accepted" or even "Delivered" can still be
 * worth re-sending (no report yet, or she says she never got it).
 */
export function canRetryManually(row: Pick<IWhatsappLog, "context" | "payload" | "manual_retry_at">): boolean {
    return row.context?.kind === "class_link" && Boolean(row.payload?.template) && !row.manual_retry_at;
}

/**
 * An admin's "Retry" on the logs page: re-sends the exact message now, at any status.
 *
 * Only once per row (a double click cannot send twice), and it takes the row
 * out of the automatic handling so the sweep does not also retry or alert for
 * it. The re-send is a new row with its own status; if THAT fails, the normal
 * rules apply to it (support is not alerted twice for the same class).
 */
export async function retryManually(logId: string): Promise<{ ok: boolean; message: string }> {
    const row = await WhatsappLog.findById(logId).lean<LogDoc>();
    if (!row) return { ok: false, message: "Log not found" };
    if (!canRetryManually(row)) {
        return {
            ok: false,
            message: row.manual_retry_at
                ? "This message was already retried"
                : "Only class links sent after this update can be re-sent (older messages did not save their content)"
        };
    }

    const now = new Date();
    const claimed = await WhatsappLog.findOneAndUpdate(
        { _id: row._id, manual_retry_at: null },
        {
            $set: {
                manual_retry_at: now,
                failure_handled_at: row.failure_handled_at ?? now,
                failure_outcome: row.failure_outcome ?? "manual_retry",
                next_retry_at: null
            }
        }
    );
    if (!claimed) return { ok: false, message: "This message was already retried" };

    try {
        const result = await retry(row);
        return result.success
            ? { ok: true, message: "Sent again. The new row shows whether WhatsApp delivers it." }
            : { ok: false, message: "MSG91 refused the message again. See the new row for the reason." };
    } catch (error: any) {
        logger.error(`Manual class-link retry failed for ${row.phone}: ${error?.message ?? error}`);
        await WhatsappLog.updateOne({ _id: row._id }, { $set: { manual_retry_at: null } });
        return { ok: false, message: "Could not send it again. Please try once more." };
    }
}

/** Handles one failed row. Returns what was done, for the sweep's log line. */
async function handleRow(row: LogDoc, now: Date): Promise<string> {
    const decision = decideFailure(row, await factsFor(row, now));

    if (decision.action === "wait") {
        await WhatsappLog.updateOne({ _id: row._id }, { $set: { next_retry_at: decision.until } });
        return "wait";
    }

    // Claim before acting, so an overlapping sweep can never send twice.
    const claimed = await WhatsappLog.findOneAndUpdate(
        { _id: row._id, failure_handled_at: null },
        { $set: { failure_handled_at: now, failure_outcome: decision.action, next_retry_at: null } },
        { new: true }
    );
    if (!claimed) return "taken";

    if (decision.action === "retry") {
        try {
            await retry(row);
        } catch (error: any) {
            logger.error(`Class-link retry failed to start for ${row.phone}: ${error?.message ?? error}`);
            await WhatsappLog.updateOne({ _id: row._id }, { $set: { failure_handled_at: null, failure_outcome: null, next_retry_at: new Date(now.getTime() + 60_000) } });
        }
        return "retry";
    }

    if (decision.action === "alert") {
        const alert = buildSupportAlert(row.phone, row.context as ClassLinkContext, decision.reason);
        const sent = await sendSupportAlert(alert).catch((error: any) => {
            logger.error(`Class-link support alert threw: ${error?.message ?? error}`);
            return false;
        });
        if (sent) {
            await WhatsappLog.updateOne({ _id: row._id }, { $set: { support_alerted_at: new Date(), failure_outcome: "alerted" }, $inc: { alert_attempts: 1 } });
            logger.warn(`Class link to ${row.phone} failed (${decision.reason}) — support alerted`);
            return "alert";
        }
        // The alert itself failed: try again later, a few times, rather than losing it.
        const attempts = (row.alert_attempts ?? 0) + 1;
        const giveUp = attempts >= MAX_ALERT_ATTEMPTS;
        await WhatsappLog.updateOne({ _id: row._id }, {
            $set: giveUp
                ? { failure_outcome: "alert_failed" }
                : { failure_handled_at: null, failure_outcome: null, next_retry_at: new Date(now.getTime() + ALERT_RETRY_MS) },
            $inc: { alert_attempts: 1 }
        });
        logger.error(`Class link to ${row.phone} failed and the SUPPORT ALERT could not be sent (try ${attempts} of ${MAX_ALERT_ATTEMPTS})`);
        return "alert_failed";
    }

    return decision.action;
}

/**
 * One sweep over class-link failures from the last day that are not handled
 * yet and are due. Oldest first, so retries keep their order.
 */
export async function processClassLinkFailures(now: Date = new Date()): Promise<Record<string, number>> {
    const rows = await WhatsappLog.find({
        "context.kind": "class_link",
        status: "failed",
        failure_handled_at: null,
        createdAt: { $gte: new Date(now.getTime() - 24 * 60 * 60_000) },
        $or: [{ next_retry_at: null }, { next_retry_at: { $lte: now } }]
    }).sort({ createdAt: 1 }).limit(100).lean<LogDoc[]>();

    const counts: Record<string, number> = {};
    for (const row of rows) {
        try {
            const outcome = await handleRow(row, now);
            counts[outcome] = (counts[outcome] ?? 0) + 1;
        } catch (error: any) {
            logger.error(`Class-link failure handling broke for row ${row._id}: ${error?.message ?? error}`);
        }
    }
    return counts;
}
