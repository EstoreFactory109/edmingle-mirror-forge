import { Model, model, Schema } from "mongoose";

/**
 * Per-recipient expiring webinar links.
 *
 * Each row is one student's private door to one webinar: an unguessable token
 * that stops working after `max_clicks` clicks or once `expires_at` passes.
 * A link a student forwards to a non-payer therefore dies quickly, and because
 * the row carries the recipient's phone, a leak is attributable.
 *
 * The click budget is enforced by an ATOMIC query in linkRedirect.controller —
 * `click_count` and `expires_at` are part of the findOneAndUpdate FILTER, not
 * checked in application code. A read-then-write would let several simultaneous
 * taps all pass their check before any of them increments.
 *
 * Reuse (see webinarLink.service) deliberately ignores `click_count`: the same
 * recipient asking for the same webinar link again gets the SAME token back,
 * even an exhausted one, so the budget is per recipient per webinar rather than
 * per message. The delivery paths send the same link more than once — 30 and 15
 * minutes before a session, again after a worker restart, again if one phone in
 * the cohort fails — and minting fresh each time would defeat the limit.
 */
export interface IShortLink {
    /** Unguessable URL-safe id; the {{1}} value in the WhatsApp button. */
    token: string;
    phone: string;
    /** Where a still-valid click redirects to. */
    original_url: string;
    click_count: number;
    max_clicks: number;
    expires_at: Date;
    last_clicked_at?: Date | null;
    createdAt?: Date;
}

const shortLinkSchema: Schema<IShortLink> = new Schema(
    {
        token: { type: String, required: true, unique: true },
        // Normalised (digits-only) recipient number, so a lookup can't miss on formatting.
        phone: { type: String, required: true },
        original_url: { type: String, required: true },
        click_count: { type: Number, required: true, default: 0 },
        // Stored per row rather than read from config at click time, so changing
        // LINK_MAX_CLICKS never retroactively revives or kills links already sent.
        max_clicks: { type: Number, required: true },
        expires_at: { type: Date, required: true },
        last_clicked_at: { type: Date, default: null }
    },
    {
        timestamps: { createdAt: true, updatedAt: false }
    }
);

// NOTE: the redirect lookup's index on `token` comes from `unique: true` in the
// field definition above. Declaring it again here would make Mongoose warn about
// a duplicate index at boot.

// The reuse lookup: newest live row for this recipient + webinar link.
shortLinkSchema.index({ phone: 1, original_url: 1, expires_at: -1 });

/**
 * Cleanup, 30 days AFTER a link expires rather than the moment it does — an
 * expired row and a missing row behave identically to a clicker, but keeping
 * them a while means "why did this student's link stop working?" is answerable.
 */
shortLinkSchema.index({ expires_at: 1 }, { expireAfterSeconds: 30 * 24 * 60 * 60 });

const ShortLink: Model<IShortLink> = model<IShortLink>("ShortLink", shortLinkSchema);

export default ShortLink;
