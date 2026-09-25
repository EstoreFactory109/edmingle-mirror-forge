import { Model, model, Schema } from "mongoose";

/**
 * A connected Gmail mailbox we watch for inbound leads.
 *
 * One row per mailbox. Holds the refresh token, which is the long-lived
 * credential — access tokens are minted per call and never stored.
 *
 * `watch_expires_at` is the field to worry about. Gmail's push watch lapses
 * after 7 days, and when it does the integration stops silently: no error, no
 * bounce, just no leads. A cron renews it well before then and this column is
 * what makes a lapse visible.
 */
const gmailConnectionSchema = new Schema({
    /** The mailbox itself, e.g. the Gmail account being watched. One per address. */
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    refresh_token: { type: String, required: true },

    /**
     * Senders whose mail triggers a WhatsApp. Empty means "trigger on nothing"
     * — deliberately fail-closed, because the alternative default would WhatsApp
     * a stranger for every newsletter that lands in the inbox.
     */
    trigger_senders: { type: [String], default: [], set: (v: string[]) => (v || []).map((s) => s.toLowerCase().trim()) },

    /** Where Gmail history reading resumes. Advanced only after a successful pass. */
    last_history_id: { type: String, default: null },

    // ---- IMAP cursor ---------------------------------------------------------
    // UID-based rather than date- or \Seen-based: dates are ambiguous across
    // clock skew, and marking messages read would hide them from the humans who
    // also use this inbox. UIDVALIDITY detects the mailbox being recreated, the
    // one case where UIDs are no longer comparable.
    imap_uid_validity: { type: String, default: null },
    imap_last_uid: { type: Number, default: null },
    watch_expires_at: { type: Date, default: null },
    last_watch_renewed_at: { type: Date, default: null },
    last_push_at: { type: Date, default: null },
    last_error: { type: String, default: null },

    /**
     * Google has rejected the refresh token; no automatic recovery is possible
     * and a human must reconnect the mailbox.
     *
     * Its own field rather than just an error string, because on a personal
     * @gmail.com with the OAuth app in "Testing" this fires every 7 days by
     * design, and it needs to be the first thing the diagnostic shows rather
     * than a line buried in a log.
     */
    needs_reconnect: { type: Boolean, default: false },

    is_active: { type: Boolean, default: true, index: true },
    connected_by: { type: Schema.Types.ObjectId, ref: "Profile", default: null }
}, { timestamps: true });

const GmailConnection: Model<any> = model<any>("GmailConnection", gmailConnectionSchema);
export default GmailConnection;
