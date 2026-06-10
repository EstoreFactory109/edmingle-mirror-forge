import { Model, model, Schema } from "mongoose";
import logger from "@/utils/logger";

/**
 * Audit log of every WhatsApp send attempt through MSG91 (OTP, reminders, etc.).
 * Wiped weekly by WhatsappLogCleanupService to keep storage bounded.
 *
 * NOTE: this lives under models/AuditLog (not models/Logs) on purpose — a bare
 * `logs` pattern in .gitignore matches a `Logs/` folder on case-insensitive
 * filesystems, which silently kept this file from being committed.
 */
export interface IWhatsappLog {
    phone: string;
    template?: string;
    success: boolean;
    requestId?: string | null;
    error?: string | null;
    createdAt?: Date;
}

const whatsappLogSchema: Schema<IWhatsappLog> = new Schema(
    {
        phone: { type: String, required: true },
        template: { type: String },
        success: { type: Boolean, required: true },
        requestId: { type: String, default: null },
        error: { type: String, default: null }
    },
    {
        timestamps: { createdAt: true, updatedAt: false }
    }
);

whatsappLogSchema.index({ createdAt: -1 });
whatsappLogSchema.index({ success: 1 });
whatsappLogSchema.index({ phone: 1 });

const WhatsappLog: Model<IWhatsappLog> = model<IWhatsappLog>("WhatsappLog", whatsappLogSchema);

/**
 * Fire-and-forget audit write. Never throws into the caller — a logging
 * failure must never break a WhatsApp send.
 */
export function recordWhatsappLog(entry: IWhatsappLog): void {
    WhatsappLog.create(entry).catch((err: any) => {
        logger.error(`Failed to write WhatsApp audit log: ${err?.message || err}`);
    });
}

export default WhatsappLog;
