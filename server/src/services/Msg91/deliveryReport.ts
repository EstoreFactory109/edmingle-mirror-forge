import WhatsappLog, { type WhatsappDeliveryStatus } from "@/models/AuditLog/whatsappLog.model";
import Msg91DeliveryReport from "@/models/AuditLog/msg91DeliveryReport.model";
import logger from "@/utils/logger";

/**
 * MSG91's "On Report Received" webhook: the real outcome of each WhatsApp we
 * sent (sent / delivered / read / failed), one report per recipient.
 *
 * Until this arrives our log only knows MSG91 ACCEPTED the request, which is
 * why a message MSG91 shows as "Failed by Meta" looked delivered on our side.
 */

export interface ParsedReport {
    requestId: string | null;
    phone: string | null;
    status: Exclude<WhatsappDeliveryStatus, "accepted">;
    rawStatus: string;
    failureCode: string | null;
    failureReason: string | null;
}

const firstString = (...values: unknown[]): string => {
    for (const value of values) {
        if (typeof value === "string" && value.trim()) return value.trim();
        if (typeof value === "number") return String(value);
    }
    return "";
};

/** MSG91 and Meta status words → ours. Null for anything that is not a status. */
export function normalizeStatus(raw: string): ParsedReport["status"] | null {
    const s = raw.toLowerCase();
    if (!s) return null;
    if (/fail|reject|undeliver|error/.test(s)) return "failed";
    if (/read|seen/.test(s)) return "read";
    if (/deliver/.test(s)) return "delivered";
    if (/sent|submit/.test(s)) return "sent";
    return null;
}

/** A failure reason may be text, or an object / list of { code, title, message }. */
function describe(value: unknown): string {
    if (!value) return "";
    if (typeof value === "string") return value;
    if (Array.isArray(value)) return value.map(describe).filter(Boolean).join("; ");
    if (typeof value === "object") {
        const v = value as Record<string, unknown>;
        return [firstString(v.code, v.errorCode, v.error_code), firstString(v.title, v.message, v.description, v.desc, v.reason)]
            .filter(Boolean)
            .join(" - ");
    }
    return String(value);
}

/** The WhatsApp/Meta error code, e.g. 131026, from a field or from the reason text. */
function extractCode(explicit: string, reason: string): string | null {
    if (explicit) return explicit;
    const match = reason.match(/\b(1[0-9]{5})\b/);
    return match ? match[1] : null;
}

/** One report, tolerant of MSG91's field-name variants and Meta's own shape. */
function parseOne(payload: any): ParsedReport | null {
    if (!payload || typeof payload !== "object") return null;

    // Meta Cloud API style, in case MSG91 forwards it unchanged.
    const meta = payload?.entry?.[0]?.changes?.[0]?.value?.statuses?.[0];
    const rawStatus = firstString(
        payload.status, payload.messageStatus, payload.message_status, payload.deliveryStatus,
        payload.eventName, payload.event, meta?.status
    );
    const status = normalizeStatus(rawStatus);
    if (!status) return null;

    const reason = describe(
        payload.failureReason ?? payload.failure_reason ?? payload.reason ?? payload.desc ??
        payload.errorReason ?? payload.error ?? payload.errors ?? meta?.errors
    );
    const code = extractCode(
        firstString(payload.errorCode, payload.error_code, payload.failureCode, payload.code, meta?.errors?.[0]?.code),
        reason
    );

    return {
        requestId: firstString(payload.requestId, payload.request_id, payload.requestID) || null,
        phone: firstString(payload.customerNumber, payload.customer_number, payload.mobile, payload.to, meta?.recipient_id) || null,
        status,
        rawStatus,
        failureCode: status === "failed" ? code : null,
        failureReason: status === "failed" ? (reason || rawStatus) : null
    };
}

/** Every report in a webhook body (MSG91 may send one object or a list). */
export function parseReports(body: unknown): ParsedReport[] {
    const items = Array.isArray(body) ? body : [body];
    return items.map(parseOne).filter((r): r is ParsedReport => r !== null);
}

const RANK: Record<WhatsappDeliveryStatus, number> = { accepted: 0, sent: 1, failed: 2, delivered: 3, read: 4 };

/**
 * Whether a report may move a row from `from` to `to`. Reports can arrive out
 * of order, so a status never goes backwards: a late "sent" cannot hide a
 * "failed" or a "delivered", and nothing replaces "failed" once it is known.
 */
export function canMoveStatus(from: WhatsappDeliveryStatus | undefined | null, to: WhatsappDeliveryStatus): boolean {
    const current = from ?? "accepted";
    if (current === "failed") return false;
    if (to === "failed") return current === "accepted" || current === "sent";
    return RANK[to] > RANK[current];
}

const digits = (value: string | null | undefined) => String(value ?? "").replace(/\D/g, "");

/** The raw body for the sample log, with phone numbers cut to their last 4 digits. */
export function maskBody(body: unknown): string {
    return JSON.stringify(body ?? null)
        .replace(/\d{6,}(\d{4})/g, "******$1")
        .slice(0, 4000);
}

/** Applies one report to its log row. Whether a row was matched. */
async function applyReport(report: ParsedReport): Promise<boolean> {
    if (!report.requestId) return false;

    // Our sends go one recipient per request, but match the phone too when the
    // report carries one, in case a request ever covers several numbers.
    const rows = await WhatsappLog.find({ requestId: report.requestId }).sort({ createdAt: -1 }).limit(20);
    if (rows.length === 0) return false;
    const reportPhone = digits(report.phone).slice(-10);
    const row = (reportPhone && rows.find((r) => digits(r.phone).slice(-10) === reportPhone)) || rows[0];

    if (!canMoveStatus(row.status, report.status)) return true;

    const set: Record<string, unknown> = { status: report.status, status_at: new Date() };
    if (report.status === "failed") {
        set.success = false;
        set.failure_code = report.failureCode;
        set.failure_reason = report.failureReason;
        set.error = report.failureReason;
    }
    // Conditional on the status we read, so two reports racing cannot both win.
    await WhatsappLog.updateOne({ _id: row._id, status: row.status ?? { $in: [null, "accepted"] } }, { $set: set });
    if (report.status === "failed") {
        logger.warn(`MSG91 report: WhatsApp "${row.template}" to ${row.phone} FAILED (${report.failureCode ?? "no code"}: ${report.failureReason})`);
    }
    return true;
}

/**
 * Handles a delivery-report webhook body. Never throws: a report we cannot use
 * is still stored in msg91_delivery_reports so the shape can be checked.
 */
export async function handleDeliveryReports(body: unknown): Promise<number> {
    let applied = 0;
    const reports = parseReports(body);
    const first = Array.isArray(body) ? body[0] : body;
    const keys = first && typeof first === "object" ? Object.keys(first).slice(0, 60) : [];

    if (reports.length === 0) {
        await Msg91DeliveryReport.create({
            request_id: null, status: null, raw_status: null, failure_code: null, failure_reason: null,
            matched: false, keys, raw: maskBody(body)
        }).catch(() => undefined);
        return 0;
    }

    for (const report of reports) {
        let matched = false;
        try {
            matched = await applyReport(report);
            if (matched) applied += 1;
        } catch (error: any) {
            logger.error(`MSG91 delivery report for ${report.requestId} could not be applied: ${error?.message ?? error}`);
        }
        await Msg91DeliveryReport.create({
            request_id: report.requestId,
            status: report.status,
            raw_status: report.rawStatus,
            failure_code: report.failureCode,
            failure_reason: report.failureReason,
            matched,
            keys,
            raw: reports.length === 1 ? maskBody(body) : ""
        }).catch((error: any) => logger.error(`MSG91 delivery report note failed: ${error?.message ?? error}`));
    }
    return applied;
}

/**
 * Whether an inbound-webhook body is really a delivery report. MSG91 can be
 * pointed at one URL for both; an inbound reply carries text, a report does not.
 */
export function looksLikeDeliveryReport(body: unknown, inboundText: string | null | undefined): boolean {
    if (inboundText && inboundText.trim()) return false;
    return parseReports(body).some((r) => r.requestId);
}
