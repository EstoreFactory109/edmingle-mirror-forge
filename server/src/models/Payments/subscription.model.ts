import { Model, model, Schema } from "mongoose";
import { IRazorpaySubscription } from "@/Types/Models.Types";

/**
 * Our mirror of a Razorpay Subscription (a UPI Autopay mandate).
 *
 * Collection is `razorpay_subscriptions`, NOT `subscriptions`: the student
 * portal already has a "Subscriptions" page that lists enrollments, and reusing
 * that name would mislead readers of both.
 *
 * See the IRazorpaySubscription doc comment for why `state` is our own enum and
 * why amounts are in paise here but rupees on Payment.
 */

const subscriptionSchema: Schema<IRazorpaySubscription> = new Schema({
    student_id: { type: Schema.Types.ObjectId, ref: "Profile", required: true, index: true },
    user_id: { type: String, required: true, index: true },
    course_id: { type: Schema.Types.ObjectId, ref: "Course", required: true, index: true },
    enrollment_id: { type: Schema.Types.ObjectId, ref: "Enrollment", default: null, index: true },
    funnel_id: { type: Schema.Types.ObjectId, ref: "Funnel", default: null, index: true },
    /** Where she bought: the website funnel or the WhatsApp funnel. Missing on old rows = website. */
    channel: { type: String, enum: ['website', 'whatsapp'], default: 'website', index: true },
    offer_key: { type: String, default: null },

    razorpay_subscription_id: { type: String, required: true, unique: true },
    razorpay_plan_id: { type: String, required: true, index: true },
    razorpay_customer_id: { type: String, default: null, index: true },
    razorpay_token_id: { type: String, default: null },
    short_url: { type: String, default: null },

    upfront_amount_paise: { type: Number, required: true, min: 0 },
    recurring_amount_paise: { type: Number, required: true, min: 1 },
    // How often recurring_amount_paise is debited. Rows created before weekly
    // billing existed have no value and are monthly (normalizeBillingInterval).
    billing_interval: { type: String, enum: ['weekly', 'monthly'], default: 'monthly' },
    mandate_max_paise: { type: Number, default: null },
    currency: { type: String, default: "INR", uppercase: true },
    payment_method: { type: String, default: null },
    upi_vpa_masked: { type: String, default: null },

    state: {
        type: String, required: true, default: 'created', index: true,
        enum: ['created', 'authenticated', 'active', 'pending', 'halted', 'paused', 'cancelled', 'completed', 'expired']
    },
    razorpay_status: { type: String, default: null },
    total_count: { type: Number, required: true },
    paid_count: { type: Number, default: 0 },
    remaining_count: { type: Number, default: 0 },
    auth_attempts: { type: Number, default: 0 },
    start_at: { type: Date, default: null },
    expire_by: { type: Date, default: null },
    charge_at: { type: Date, default: null },
    current_start: { type: Date, default: null },
    current_end: { type: Date, default: null },
    ended_at: { type: Date, default: null },
    authenticated_at: { type: Date, default: null },
    cancelled_at: { type: Date, default: null },
    cancel_reason: {
        type: String, default: null,
        enum: ['student_ui', 'student_whatsapp', 'admin', 'razorpay', 'inferred_halted', null]
    },
    cancel_at_cycle_end: { type: Boolean, default: false },
    // When she decided to leave — see the field's doc comment on
    // IRazorpaySubscription for why cancelled_at cannot serve this purpose.
    // Indexed because the win-back automation's only query filters on it.
    cancel_requested_at: { type: Date, default: null, index: true },

    // When the day-2 "thank you, here's a free bonus" WhatsApp went out. Lives
    // here rather than on FunnelLead because the trigger — authenticated_at —
    // already lives here, and because it is keyed to THIS mandate rather than
    // to the student+funnel pair: a later re-subscribe is a new row with its
    // own authenticated_at, so it earns its own bonus message on its own day 2
    // rather than being silently skipped as "already sent".
    free_bonus_sent_at: { type: Date, default: null },

    last_charge_at: { type: Date, default: null },
    last_failure_at: { type: Date, default: null },
    last_failure_code: { type: String, default: null },
    last_failure_description: { type: String, default: null },
    consecutive_failures: { type: Number, default: 0 },

    predebit_reminders_sent: { type: [String], default: [] },

    last_synced_at: { type: Date, default: null },
    drift_detected_at: { type: Date, default: null },

    notes_snapshot: { type: Schema.Types.Mixed, default: {} },
    // Which batch the visitor picked, and whether the join has been applied.
    // Membership itself lives on the Batch/SubBatch side.
    batch_id: { type: Schema.Types.ObjectId, ref: "Batch", default: null },
    batch_joined: { type: Boolean, default: false },
    today_class_link_sent_at: { type: Date, default: null },
    // Stamped once each conversion has reached Meta. Claimed atomically before
    // the send, because the ₹99 is seen three ways (webhook, the status poll,
    // reconciliation) and must be reported once; released if Meta fails, so the
    // retry sweep picks it up.
    conversion_demo_sent_at: { type: Date, default: null },
    conversion_first_month_sent_at: { type: Date, default: null },
    // When the BROWSER reported firing the ₹99 Google Ads conversion / Meta
    // pixel Purchase, and from where ('handler' = Razorpay success callback,
    // 'poll' = the paying screen's status poll). Set once. Without it there is
    // no way to tell a tag that never ran from one the ad platform dropped.
    browser_conversion_at: { type: Date, default: null },
    browser_conversion_source: { type: String, enum: ['handler', 'poll', null], default: null },
    browser_conversion_tags: {
        type: new Schema({ gtag: Boolean, fbq: Boolean }, { _id: false }),
        default: null
    },
    // Demo-week WhatsApps already sent for THIS mandate ('B1', 'B4', …), so a
    // re-subscribe gets its own week. Claimed before each send.
    demo_week_sent: { type: [String], default: [] }
}, { timestamps: true, collection: "razorpay_subscriptions" });

// The two cron queries.
subscriptionSchema.index({ state: 1, charge_at: 1 });
subscriptionSchema.index({ state: 1, last_synced_at: 1 });

/**
 * ONE live mandate per student per course, enforced by the database.
 *
 * This is the single most valuable constraint in the recurring flow. Without it
 * a double-tap on "Pay" creates two Razorpay subscriptions, the customer can
 * authorise both, and they are debited twice every month. A code-level check
 * cannot close that race; a unique index can.
 *
 * Partial so that cancelled/expired/completed rows do not block a genuine
 * re-purchase later.
 */
subscriptionSchema.index(
    { student_id: 1, course_id: 1 },
    {
        unique: true,
        partialFilterExpression: {
            state: { $in: ['created', 'authenticated', 'active', 'pending', 'paused'] }
        }
    }
);

const RazorpaySubscription: Model<IRazorpaySubscription> =
    model<IRazorpaySubscription>("RazorpaySubscription", subscriptionSchema);

export default RazorpaySubscription;
