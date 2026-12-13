import { Model, model, Schema, Types } from "mongoose";
import logger from "@/utils/logger";

/**
 * Audit log of every WhatsApp send attempt through MSG91 (OTP, reminders, etc.).
 * Rows older than 30 days are deleted nightly by WhatsappLogCleanupService.
 *
 * NOTE: this lives under models/AuditLog (not models/Logs) on purpose — a bare
 * `logs` pattern in .gitignore matches a `Logs/` folder on case-insensitive
 * filesystems, which silently kept this file from being committed.
 *
 * `success` only says MSG91 ACCEPTED the request. Whether WhatsApp actually
 * delivered it arrives later on MSG91's delivery-report webhook and lands in
 * `status` (see services/Msg91/deliveryReport.ts). A row with no report yet
 * stays "accepted".
 */
export type WhatsappDeliveryStatus = "accepted" | "sent" | "delivered" | "read" | "failed";

export interface IWhatsappLog {
    phone: string;
    template?: string;
    success: boolean;
    requestId?: string | null;
    error?: string | null;
    createdAt?: Date;

    status?: WhatsappDeliveryStatus;
    status_at?: Date | null;
    failure_code?: string | null;
    failure_reason?: string | null;
    /** True when MSG91 refused the send outright (not a later delivery report). */
    rejected_on_send?: boolean;

    /** Class-link sends only: what the message was about (see sendContext.ts). */
    context?: Record<string, any> | null;
    /** Class-link sends only: the template and options, so a retry is identical. */
    payload?: { template: string; options: Record<string, any> } | null;
    attempt?: number;
    retry_of?: Types.ObjectId | null;
    /** Set once a failure has been handled (retried, alerted, or superseded). */
    failure_handled_at?: Date | null;
    failure_outcome?: string | null;
    next_retry_at?: Date | null;
    support_alerted_at?: Date | null;
    /** Tries at sending the support alert, which is itself retried if it fails. */
    alert_attempts?: number;
    /** Set when an admin re-sent this message by hand from the logs page. */
    manual_retry_at?: Date | null;
}

const whatsappLogSchema: Schema<IWhatsappLog> = new Schema(
    {
        phone: { type: String, required: true },
        template: { type: String },
        success: { type: Boolean, required: true },
        requestId: { type: String, default: null },
        error: { type: String, default: null },

        status: { type: String, enum: ["accepted", "sent", "delivered", "read", "failed"] },
        status_at: { type: Date, default: null },
        failure_code: { type: String, default: null },
        failure_reason: { type: String, default: null },
        rejected_on_send: { type: Boolean, default: false },

        context: { type: Schema.Types.Mixed, default: null },
        payload: { type: Schema.Types.Mixed, default: null },
        attempt: { type: Number, default: 1 },
        retry_of: { type: Schema.Types.ObjectId, default: null },
        failure_handled_at: { type: Date, default: null },
        failure_outcome: { type: String, default: null },
        next_retry_at: { type: Date, default: null },
        support_alerted_at: { type: Date, default: null },
        alert_attempts: { type: Number, default: 0 },
        manual_retry_at: { type: Date, default: null }
    },
    {
        timestamps: { createdAt: true, updatedAt: false }
    }
);

whatsappLogSchema.index({ createdAt: -1 });
whatsappLogSchema.index({ success: 1 });
whatsappLogSchema.index({ status: 1 });
whatsappLogSchema.index({ phone: 1 });
whatsappLogSchema.index({ requestId: 1 });
// The failure handler's sweep: class-link failures not yet handled.
whatsappLogSchema.index({ "context.kind": 1, status: 1, failure_handled_at: 1 });

const WhatsappLog: Model<IWhatsappLog> = model<IWhatsappLog>("WhatsappLog", whatsappLogSchema);

/**
 * Fire-and-forget audit write. Never throws into the caller — a logging
 * failure must never break a WhatsApp send.
 */
export function recordWhatsappLog(entry: IWhatsappLog): void {
    void createWhatsappLog(entry);
}

/** The same write, awaitable, for callers that need the row (class links). */
export async function createWhatsappLog(entry: IWhatsappLog): Promise<void> {
    const status: WhatsappDeliveryStatus = entry.status ?? (entry.success ? "accepted" : "failed");
    try {
        await WhatsappLog.create({
            ...entry,
            status,
            status_at: entry.status_at ?? new Date(),
            rejected_on_send: entry.rejected_on_send ?? !entry.success
        });
    } catch (err: any) {
        logger.error(`Failed to write WhatsApp audit log: ${err?.message || err}`);
    }
}

export default WhatsappLog;
