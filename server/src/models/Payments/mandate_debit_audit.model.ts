import { Model, model, Schema } from "mongoose";
import { IMandateDebitAudit } from "@/Types/Models.Types";

/**
 * One best-effort row per debit attempt, following the RenewalAudit pattern.
 *
 * Its whole job is answering "why does this customer's access end on that date?"
 * months later, for a disputing customer or a confused admin. Writes here must
 * never throw into the caller: an audit failure is not worth losing a payment
 * record over.
 */
const mandateDebitAuditSchema: Schema<IMandateDebitAudit> = new Schema({
    subscription_id: { type: Schema.Types.ObjectId, ref: "RazorpaySubscription", default: null, index: true },
    razorpay_subscription_id: { type: String, default: "", index: true },
    enrollment_id: { type: Schema.Types.ObjectId, ref: "Enrollment", default: null },
    student_id: { type: Schema.Types.ObjectId, ref: "Profile", default: null, index: true },
    course_id: { type: Schema.Types.ObjectId, ref: "Course", default: null },
    razorpay_payment_id: { type: String, default: null },
    razorpay_invoice_id: { type: String, default: null },
    // paid_count at the time of the charge, so cycles can be counted.
    cycle_number: { type: Number, default: 0 },
    amount_paise: { type: Number, default: 0 },
    kind: { type: String, required: true, enum: ['upfront', 'recurring', 'retry'] },
    old_expire_date: { type: Date, default: null },
    new_expire_date: { type: Date, default: null },
    // Which rule produced new_expire_date.
    computed_from: { type: String, default: "none" },
    outcome: { type: String, required: true },
    // Joins back to the raw delivery in razorpay_webhook_events.
    webhook_event_id: { type: String, default: "" },
    notes: { type: String, default: null }
}, { timestamps: { createdAt: true, updatedAt: false } });

mandateDebitAuditSchema.index({ createdAt: -1 });

const MandateDebitAudit: Model<IMandateDebitAudit> =
    model<IMandateDebitAudit>("MandateDebitAudit", mandateDebitAuditSchema);

export default MandateDebitAudit;
