import { Model, model, Schema } from "mongoose";
import { IFunnelLead, IFunnelLeadAnswer } from "@/Types/Models.Types";

/**
 * Quiz submissions from the marketing funnels.
 *
 * See the IFunnelLead doc comment for why this is a separate, append-only
 * collection rather than fields on `Profile`.
 */

const AnswerSchema: Schema<IFunnelLeadAnswer> = new Schema({
    // The question's stable id, so a reworded question does not orphan answers.
    question_key: { type: String, required: true, maxLength: 60 },
    // Captured verbatim so the record is self-describing even after an admin
    // edits the funnel's wording.
    question_text: { type: String, default: "", maxLength: 300 },
    answer: { type: String, required: true, maxLength: 300 }
}, { _id: false });

const funnelLeadSchema: Schema<IFunnelLead> = new Schema({
    profile_id: { type: Schema.Types.ObjectId, ref: "Profile", required: true, index: true },
    // Slug is authoritative; funnel_id is set when known. Neither is required,
    // so a lead is never lost because a funnel was renamed or removed.
    funnel_slug: { type: String, required: false, default: "p101", index: true },
    funnel_id: { type: Schema.Types.ObjectId, ref: "Funnel", required: false, default: null },

    answers: { type: [AnswerSchema], default: [] },

    week: { type: Number, required: false, min: 1, max: 45 },
    first_baby: { type: Boolean, required: false },
    main_concern: { type: String, required: false, maxLength: 120 },
    exercise_restricted: { type: String, enum: ["no", "yes", "unsure"], required: false },
    partner_joining: { type: String, enum: ["yes", "maybe", "no"], required: false },
    batch_preference: { type: String, required: false, maxLength: 60 },

    utm: {
        source: { type: String, default: "", maxLength: 120 },
        medium: { type: String, default: "", maxLength: 120 },
        campaign: { type: String, default: "", maxLength: 200 },
        content: { type: String, default: "", maxLength: 200 },
        term: { type: String, default: "", maxLength: 200 }
    },
    referrer: { type: String, default: "", maxLength: 600 },
    // Hashed, never the raw address: enough to spot one source hammering the
    // endpoint, not enough to be personal data we have to defend.
    ip_hash: { type: String, default: "", maxLength: 64 },
    user_agent: { type: String, default: "", maxLength: 400 },
    // Ad-click ids and Meta's browser cookies, so the server-side conversions
    // sent later (₹99, first month) match the click that brought her in.
    gclid: { type: String, default: "", maxLength: 300 },
    fbclid: { type: String, default: "", maxLength: 500 },
    fbp: { type: String, default: "", maxLength: 300 },
    fbc: { type: String, default: "", maxLength: 600 },
    capi_signup_sent_at: { type: Date, default: null },

    is_new_account: { type: Boolean, required: true, default: true },
    converted_at: { type: Date, default: null },

    // ---- nurture sequence ---------------------------------------------------
    // Stages already delivered. Persisted, not in-memory, so a worker restart
    // cannot send someone the same follow-up twice.
    nurture_sent: { type: [String], default: [] },
    // When the most recent stage actually went out. Stage spacing is measured
    // from THIS as well as from registration, so a sequence that starts late
    // (quiet hours, an outage, a template approved days after signup) still
    // spreads its messages a day apart instead of firing them back to back.
    nurture_last_sent_at: { type: Date, default: null },

    // ---- win-back sequence (cancelled before the first recurring debit) ------
    // Kept separate from nurture_sent above: that sequence is timed from
    // registration and this one from the cancellation, and one person can pass
    // through both. A shared array would let a pre-purchase stage silently
    // suppress a post-cancellation one.
    cancel_nurture_sent: { type: [String], default: [] },
    cancel_nurture_last_sent_at: { type: Date, default: null },

    // The offer attached to stages 2 and 3. The token travels in the link; the
    // percent and deadline are only ever read back from HERE at checkout, never
    // taken from the query string, so a forwarded link cannot be edited into a
    // bigger discount or a later deadline.
    discount_token: { type: String, default: null, index: true, sparse: true },
    discount_percent: { type: Number, default: null, min: 0, max: 100 },
    discount_expires_at: { type: Date, default: null }
}, { timestamps: true });

// The per-learner history view, newest first.
funnelLeadSchema.index({ profile_id: 1, createdAt: -1 });
// Funnel-level reporting.
funnelLeadSchema.index({ funnel_slug: 1, createdAt: -1 });

const FunnelLead: Model<IFunnelLead> = model<IFunnelLead>("FunnelLead", funnelLeadSchema);

export default FunnelLead;
