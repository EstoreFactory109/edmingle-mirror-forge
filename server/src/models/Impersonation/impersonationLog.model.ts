import mongoose, { Schema, Document } from 'mongoose';

// Audit trail for admin "login as user" sessions. One row per session:
// created when an admin starts impersonating, closed (ended_at set) on exit
// or left open if the session simply expires.
export interface IImpersonationLog extends Document {
    admin_id: mongoose.Types.ObjectId;
    admin_email: string;
    target_user_id: mongoose.Types.ObjectId;
    target_email: string;
    target_role: string;
    ip?: string;
    user_agent?: string;
    started_at: Date;
    ended_at?: Date | null;
}

const impersonationLogSchema = new Schema<IImpersonationLog>({
    admin_id: { type: Schema.Types.ObjectId, ref: 'Profile', required: true },
    admin_email: { type: String, required: true },
    target_user_id: { type: Schema.Types.ObjectId, ref: 'Profile', required: true },
    target_email: { type: String, required: true },
    target_role: { type: String, required: true },
    ip: { type: String, required: false },
    user_agent: { type: String, required: false },
    started_at: { type: Date, default: Date.now },
    ended_at: { type: Date, default: null },
}, {
    timestamps: true,
    collection: 'impersonation_logs'
});

impersonationLogSchema.index({ admin_id: 1, started_at: -1 });
impersonationLogSchema.index({ target_user_id: 1, started_at: -1 });

const ImpersonationLog = mongoose.model<IImpersonationLog>('ImpersonationLog', impersonationLogSchema);

export default ImpersonationLog;
