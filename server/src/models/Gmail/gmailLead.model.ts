import { Model, model, Schema } from "mongoose";

/**
 * One inbound email we have already handled.
 *
 * Exists primarily as an idempotency key. Pub/Sub delivers at least once and
 * Gmail's history list can replay the same message across overlapping pushes,
 * so without a unique record per message id one form submission becomes two or
 * three WhatsApps to the same person.
 *
 * The row is written BEFORE the send is attempted, precisely so a crash
 * mid-send cannot turn into a duplicate on the retry. It doubles as the audit
 * trail for what was extracted and which funnel was chosen.
 */
const gmailLeadSchema = new Schema({
    /** Gmail's immutable message id. The idempotency key. */
    gmail_message_id: { type: String, required: true, unique: true },
    connection_email: { type: String, default: null, index: true },

    from_address: { type: String, default: null },
    subject: { type: String, default: null },

    lead_name: { type: String, default: null },
    lead_phone: { type: String, default: null },
    lead_email: { type: String, default: null },
    /** Everything the parser found, for diagnosing a bad extraction later. */
    parsed_fields: { type: Schema.Types.Mixed, default: {} },

    funnel_slug: { type: String, default: null },
    /** Which signal chose it — explicit_slug | course_name | script | ai | default. */
    funnel_reason: { type: String, default: null },

    status: {
        type: String, required: true, default: 'pending', index: true,
        enum: ['pending', 'sent', 'skipped', 'failed']
    },
    skip_reason: { type: String, default: null },
    error: { type: String, default: null },
    sent_at: { type: Date, default: null }
}, { timestamps: true });

// Kept a year for support and attribution, then cleaned up on its own.
gmailLeadSchema.index({ createdAt: 1 }, { expireAfterSeconds: 365 * 24 * 60 * 60 });

const GmailLead: Model<any> = model<any>("GmailLead", gmailLeadSchema);
export default GmailLead;
