import { Model, model, Schema } from "mongoose";

/**
 * Per-recipient expiring webinar links.
 *
 * Each row is one student's private door to one webinar: an unguessable token
 * that stops working once `expires_at` passes. Because the row carries the
 * recipient's phone, a leak is attributable.
 */
export interface IShortLink {
    /** Unguessable URL-safe id; the {{1}} value in the WhatsApp button. */
    token: string;
    phone: string;
    /** Where a still-valid click redirects to. */
    original_url: string;
    click_count: number;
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
        // Reporting only — clicks never expire a link.
        click_count: { type: Number, required: true, default: 0 },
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
