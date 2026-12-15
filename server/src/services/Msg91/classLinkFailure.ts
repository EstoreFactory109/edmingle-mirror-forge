import { env } from "@/config/configurations";
import WhatsappLog, { type IWhatsappLog } from "@/models/AuditLog/whatsappLog.model";
import { sendMsg91WaTemplate, sendMsg91WaText } from "@/services/Msg91/sendMsg91Otp.service";
import { withPlainRetryContext, withRetryContext, type ClassLinkContext } from "@/services/Msg91/sendContext";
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

/**
 * Meta codes for "try again later": rate limits and temporary WhatsApp errors.
 * Not 131049 (Meta "held it back for healthy engagement"): Meta says to wait at
 * least 24 hours before resending, so a retry minutes later before class does
 * nothing and only delays the support alert.
 */
const RETRYABLE_CODES = new Set(["130429", "131048", "131056", "131000", "131016", "133004", "network"]);

export function isRetryable(code: string | null | undefined, reason: string | null | undefined): boolean {
    const c = String(code ?? "");
    if (RETRYABLE_CODES.has(c)) return true;
    if (/^http_5\d\d$/.test(c)) return true;
    return /timeout|timed out|ECONNRESET|ECONNREFUSED|ETIMEDOUT|socket hang up|temporar|try again|rate limit|throttl|dropped due to ttl|ttl.*expired/i
        .test(String(reason ?? ""));
}

/**
 * Why it failed, for the support team: no codes, no jargon. "She" because the
 * students are expecting mothers. Based on Meta's official WhatsApp error code
 * list and MSG91's own error/TTL help pages. Each line says what happened and,
 * where it matters, whether it is something on her side or ours.
 */
const SIMPLE_BY_CODE: Record<string, string> = {
    // Her phone / her WhatsApp
    "131026": "this number is not on WhatsApp, or her WhatsApp app is too old or not set up fully",
    "131050": "she has turned off promotional messages from businesses on her WhatsApp",
    "130403": "her number is blocked on our WhatsApp account",
    "131047": "she has not replied to us in the last 24 hours, so WhatsApp only allows an approved message format",
    "131021": "the message was sent to our own WhatsApp number by mistake",
    // Meta decided not to deliver
    "131049": "WhatsApp chose not to deliver it, to stop her getting too many business messages. Trying again the same day usually does not work",
    "130472": "WhatsApp held it back as part of its own testing on her number. Nothing is wrong on our side",
    // Too many messages
    "130429": "too many messages went out at the same time and WhatsApp asked us to slow down",
    "131048": "WhatsApp has limited our sending because too many people marked our messages as spam",
    "131056": "we sent her too many messages in a short time, so WhatsApp held this one back",
    // Temporary WhatsApp problems
    "131000": "WhatsApp had a temporary problem on their side",
    "131016": "WhatsApp had a temporary problem on their side",
    "133004": "WhatsApp had a temporary problem on their side",
    // Our message (tech team)
    "132000": "the details filled into the message did not match the approved message format (the tech team needs to fix it)",
    "132012": "the details filled into the message did not match the approved message format (the tech team needs to fix it)",
    "132001": "this message format is not approved on WhatsApp yet, or was deleted (the tech team needs to fix it)",
    "132005": "the message was too long for its approved format (the tech team needs to fix it)",
    "132007": "WhatsApp says this message breaks its content rules (the tech team needs to fix it)",
    "132015": "WhatsApp paused this message format because of low quality (the tech team needs to fix it)",
    "132016": "WhatsApp switched this message format off permanently because of low quality (the tech team needs to fix it)",
    "131051": "WhatsApp does not support this kind of message (the tech team needs to fix it)",
    "131053": "the picture or file in the message could not be uploaded (the tech team needs to fix it)",
    "131005": "our system sent the message to WhatsApp incorrectly (the tech team needs to fix it)",
    "131008": "our system sent the message to WhatsApp incorrectly (the tech team needs to fix it)",
    "131009": "our system sent the message to WhatsApp incorrectly (the tech team needs to fix it)",
    "135000": "our system sent the message to WhatsApp incorrectly (the tech team needs to fix it)",
    // Our WhatsApp business account (admin/tech team)
    "131042": "there is a payment problem with our WhatsApp business account (the admin team needs to fix it)",
    "131031": "our WhatsApp business account is locked or restricted (the admin team needs to fix it)",
    "368": "our WhatsApp business account is restricted for breaking a WhatsApp rule (the admin team needs to fix it)",
    "131057": "our WhatsApp business account is under maintenance by WhatsApp",
    "130497": "our WhatsApp business account is not allowed to message numbers in her country",
    "133010": "our WhatsApp sending number is not registered properly (the tech team needs to fix it)",
    "131063": "WhatsApp blocked this promotional message on our account (the tech team needs to fix it)",
    "131064": "WhatsApp limited our messages because a message format was in the wrong category (the tech team needs to fix it)",
    // Codes from our own sender
    "invalid_phone": "the phone number saved for her is not a valid WhatsApp number",
    "not_configured": "WhatsApp sending is not set up correctly on our system (the tech team needs to fix it)",
    "network": "our system could not reach WhatsApp (internet/network problem)",
};

export function toSimpleReason(code: string | null | undefined, reason: string | null | undefined): string {
    const c = String(code ?? "");
    const r = String(reason ?? "").toLowerCase();
    if (SIMPLE_BY_CODE[c]) return SIMPLE_BY_CODE[c];
    if (/^http_5\d\d$/.test(c)) return "WhatsApp had a temporary problem on their side";
    // MSG91 gives no code for this one: "Message dropped due to TTL for the
    // template passed". The message reached WhatsApp but not her phone within
    // the time limit set on that message format, so WhatsApp gave up. Checked
    // before the "template" wording below, which it would otherwise match.
    if (/\bttl\b|time.to.live|dropped/.test(r)) {
        return "her phone did not receive it in time (it was probably switched off or had no internet), so WhatsApp gave up and dropped the message";
    }
    if (/undeliverable|not.*on whatsapp|not a whatsapp|incapable/.test(r)) return SIMPLE_BY_CODE["131026"];
    if (/stop.*marketing|opted out/.test(r)) return SIMPLE_BY_CODE["131050"];
    if (/ecosystem|healthy/.test(r)) return SIMPLE_BY_CODE["131049"];
    if (/rate limit|throttl/.test(r)) return SIMPLE_BY_CODE["130429"];
    if (/spam/.test(r)) return SIMPLE_BY_CODE["131048"];
    if (/service unavailable|something went wrong|unknown error/.test(r)) return SIMPLE_BY_CODE["131000"];
    if (/timeout|timed out|econn|socket/.test(r)) return SIMPLE_BY_CODE["network"];
    if (/balance|credit|insufficient|wallet/.test(r)) return "our WhatsApp sending balance has run out";
    if (/invalid.*(number|phone)/.test(r)) return SIMPLE_BY_CODE["invalid_phone"];
    if (/template.*(not exist|does not exist|not found|not approved)/.test(r)) return SIMPLE_BY_CODE["132001"];
    if (/template.*(paused)/.test(r)) return SIMPLE_BY_CODE["132015"];
    if (/template.*(disabled)/.test(r)) return SIMPLE_BY_CODE["132016"];
    if (/param/.test(r)) return SIMPLE_BY_CODE["132000"];
    if (/^132\d{3}$/.test(c)) return "something is wrong with this message format (the tech team needs to fix it)";
    if (/restricted|locked|policy/.test(r)) return SIMPLE_BY_CODE["131031"];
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
    const info = { attempt, retryOf: String(row.retry_of ?? row._id) };
    const send = () => sendMsg91WaTemplate(row.phone, payload.template, payload.options);
    logger.info(`WhatsApp retry of "${row.template}" (attempt ${attempt}) → ${row.phone} (${row.failure_code ?? "no code"})`);
    return row.context?.kind === "class_link"
        ? withRetryContext(row.context as ClassLinkContext, row.phone, info, send)
        : withPlainRetryContext(info, send);
}

/**
 * Whether a log row can be re-sent by hand: any message whose content is
 * stored (every template message except OTPs, sent after this update),
 * whatever its status. "Accepted" or even "Delivered" can still be worth
 * re-sending (no report yet, or she says she never got it).
 */
export function canRetryManually(row: Pick<IWhatsappLog, "context" | "payload" | "manual_retry_at">): boolean {
    return Boolean(row.payload?.template) && !row.manual_retry_at;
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
                : "This message cannot be re-sent: it is an OTP, or it was sent before this update and its content was not saved"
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
        logger.error(`Manual WhatsApp retry failed for ${row.phone}: ${error?.message ?? error}`);
        await WhatsappLog.updateOne({ _id: row._id }, { $set: { manual_retry_at: null } });
        return { ok: false, message: "Could not send it again. Please try once more." };
    }
}

/**
 * Every other WhatsApp (renewals, reminders, offers, payment notices — never
 * OTPs, whose content is not stored): a failure a retry can fix is re-sent up
 * to 3 times. No support alert; the logs page shows the final result.
 *
 * Not urgent like a class link, so the waits are longer (5 min, 30 min, 2 h:
 * long enough for a phone that was off to come back), only at hours people
 * are awake, and never more than a day after the first send, when the message
 * could be out of date.
 */
export const GENERAL_RETRY_DELAYS_MS = [5, 30, 120].map((m) => m * 60_000);
export const GENERAL_RETRY_MAX_AGE_MS = 24 * 60 * 60_000;
/** Retries go out between 9 AM and 9 PM India time. */
const AWAKE_FROM_HOUR_IST = 9;
const AWAKE_UNTIL_HOUR_IST = 21;
const IST_OFFSET_MS = 5.5 * 60 * 60_000;

/** `at`, or 9 AM IST next if `at` falls at night (9 PM – 9 AM IST). */
export function nextAwakeTime(at: Date): Date {
    const ist = new Date(at.getTime() + IST_OFFSET_MS);
    const hour = ist.getUTCHours();
    if (hour >= AWAKE_FROM_HOUR_IST && hour < AWAKE_UNTIL_HOUR_IST) return at;
    const morning = new Date(ist);
    if (hour >= AWAKE_UNTIL_HOUR_IST) morning.setUTCDate(morning.getUTCDate() + 1);
    morning.setUTCHours(AWAKE_FROM_HOUR_IST, 0, 0, 0);
    return new Date(morning.getTime() - IST_OFFSET_MS);
}

export type GeneralFailureDecision =
    | { action: "superseded" }
    | { action: "wait"; until: Date }
    | { action: "retry" }
    | { action: "give_up"; outcome: "not_retryable" | "retries_used" | "too_late" };

/** What to do with one failed row that is not a class link. Pure, so it is unit-tested. */
export function decideGeneralFailure(
    row: Pick<IWhatsappLog, "attempt" | "rejected_on_send" | "failure_code" | "failure_reason" | "status_at" | "createdAt">,
    facts: { hasLaterSend: boolean; firstSentAt: Date; now: Date }
): GeneralFailureDecision {
    if (facts.hasLaterSend) return { action: "superseded" };
    if (!isRetryable(row.failure_code, row.failure_reason)) return { action: "give_up", outcome: "not_retryable" };
    const attempt = row.attempt ?? 1;
    if (attempt > MAX_RETRIES) return { action: "give_up", outcome: "retries_used" };

    const createdAt = new Date(row.createdAt ?? facts.now).getTime();
    const failedAt = new Date(row.status_at ?? row.createdAt ?? facts.now).getTime();
    // MSG91 refused the first send outright: many senders try again on their
    // own next run, so give them half an hour first (a later send supersedes).
    const wait = row.rejected_on_send && attempt === 1
        ? Math.max(CALLER_RETRY_GRACE_MS, GENERAL_RETRY_DELAYS_MS[0])
        : GENERAL_RETRY_DELAYS_MS[attempt - 1];
    const due = nextAwakeTime(new Date(Math.max(failedAt, createdAt) + wait));
    if (due.getTime() - facts.firstSentAt.getTime() > GENERAL_RETRY_MAX_AGE_MS) return { action: "give_up", outcome: "too_late" };
    if (facts.now.getTime() < due.getTime()) return { action: "wait", until: due };
    return { action: "retry" };
}

async function generalFactsFor(row: LogDoc, now: Date) {
    const chainId = row.retry_of ?? row._id;
    const [later, first] = await Promise.all([
        WhatsappLog.exists({
            phone: row.phone,
            template: row.template,
            _id: { $ne: row._id },
            retry_of: { $ne: chainId },
            createdAt: { $gt: new Date(row.createdAt ?? now) }
        }),
        row.retry_of ? WhatsappLog.findById(row.retry_of).select("createdAt").lean<{ createdAt?: Date }>() : null
    ]);
    return { hasLaterSend: Boolean(later), firstSentAt: new Date(first?.createdAt ?? row.createdAt ?? now), now };
}

async function handleGeneralRow(row: LogDoc, now: Date): Promise<string> {
    const decision = decideGeneralFailure(row, await generalFactsFor(row, now));
    if (decision.action === "wait") {
        await WhatsappLog.updateOne({ _id: row._id }, { $set: { next_retry_at: decision.until } });
        return "wait";
    }
    const outcome = decision.action === "give_up" ? decision.outcome : decision.action;
    const claimed = await WhatsappLog.findOneAndUpdate(
        { _id: row._id, failure_handled_at: null },
        { $set: { failure_handled_at: now, failure_outcome: outcome, next_retry_at: null } }
    );
    if (!claimed) return "taken";
    if (decision.action === "retry") {
        try {
            await retry(row);
        } catch (error: any) {
            logger.error(`WhatsApp retry failed to start for ${row.phone}: ${error?.message ?? error}`);
            await WhatsappLog.updateOne({ _id: row._id }, { $set: { failure_handled_at: null, failure_outcome: null, next_retry_at: new Date(now.getTime() + 60_000) } });
        }
    }
    return outcome;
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
 * One sweep over failed WhatsApps from the last day that are not handled yet
 * and are due: class links (retry, then alert support) and every other message
 * whose content is stored (retry only). Oldest first, so retries keep their order.
 */
export async function processClassLinkFailures(now: Date = new Date()): Promise<Record<string, number>> {
    const due = {
        status: "failed",
        failure_handled_at: null,
        createdAt: { $gte: new Date(now.getTime() - 26 * 60 * 60_000) },
        $or: [{ next_retry_at: null }, { next_retry_at: { $lte: now } }]
    };
    const [classRows, otherRows] = await Promise.all([
        WhatsappLog.find({ ...due, "context.kind": "class_link" }).sort({ createdAt: 1 }).limit(100).lean<LogDoc[]>(),
        WhatsappLog.find({ ...due, "context.kind": { $ne: "class_link" }, "payload.template": { $exists: true } }).sort({ createdAt: 1 }).limit(100).lean<LogDoc[]>()
    ]);

    const counts: Record<string, number> = {};
    for (const row of [...classRows, ...otherRows]) {
        try {
            const outcome = row.context?.kind === "class_link" ? await handleRow(row, now) : await handleGeneralRow(row, now);
            counts[outcome] = (counts[outcome] ?? 0) + 1;
        } catch (error: any) {
            logger.error(`WhatsApp failure handling broke for row ${row._id}: ${error?.message ?? error}`);
        }
    }
    return counts;
}
