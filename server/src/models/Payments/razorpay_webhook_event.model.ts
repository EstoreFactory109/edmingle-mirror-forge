import { Model, model, Schema } from "mongoose";
import { IRazorpayWebhookEvent } from "@/Types/Models.Types";

/**
 * Store-and-forward log of Razorpay webhook deliveries.
 *
 * See the IRazorpayWebhookEvent doc comment for why events are persisted and
 * ACKed before being processed.
 */
const webhookEventSchema: Schema<IRazorpayWebhookEvent> = new Schema({
    // Razorpay's own per-event id, or a hash of the body when that header is
    // absent. Unique, and therefore the idempotency key: a retried delivery
    // fails this insert and is ignored rather than applied twice.
    event_id: { type: String, required: true, unique: true },
    event: { type: String, required: true, index: true },
    account_id: { type: String, default: "" },
    raw_body: { type: String, required: true },
    signature: { type: String, required: true },
    razorpay_subscription_id: { type: String, default: null, index: true },
    razorpay_payment_id: { type: String, default: null },
    razorpay_order_id: { type: String, default: null },
    status: {
        type: String, required: true, default: 'received',
        enum: ['received', 'processing', 'processed', 'failed', 'ignored', 'dead']
    },
    attempts: { type: Number, default: 0 },
    next_attempt_at: { type: Date, default: null },
    last_error: { type: String, default: null },
    processed_at: { type: Date, default: null },
    event_created_at: { type: Date, default: null }
}, { timestamps: true });

// The retry drain.
webhookEventSchema.index({ status: 1, next_attempt_at: 1 });
webhookEventSchema.index({ razorpay_subscription_id: 1, createdAt: -1 });

// raw_body would otherwise grow without bound. Six months is long enough to
// investigate a historical dispute.
webhookEventSchema.index({ createdAt: 1 }, { expireAfterSeconds: 180 * 24 * 60 * 60 });

const RazorpayWebhookEvent: Model<IRazorpayWebhookEvent> =
    model<IRazorpayWebhookEvent>("RazorpayWebhookEvent", webhookEventSchema);

export default RazorpayWebhookEvent;
