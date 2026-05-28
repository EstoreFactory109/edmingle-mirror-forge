import mongoose, { Schema, Document } from 'mongoose';

// Per-renewal audit record. Inserted best-effort after a successful renewal
// payment is verified. Lets admins reconstruct what happened when a customer
// disputes the math, AND surfaces broken-pricing failures via outcome=
// 'expire_date_not_computed'.
export interface IRenewalAudit extends Document {
    enrollment_id: mongoose.Types.ObjectId;
    student_id: mongoose.Types.ObjectId;
    authenticated_user_id: string;
    course_id?: mongoose.Types.ObjectId;
    payment_id: string;
    razorpay_order_id: string;
    old_expire_date: Date | null;
    new_expire_date: Date | null;
    renewal_base_date: Date;
    amount: number | null;
    pricing_plan_id?: mongoose.Types.ObjectId | null;
    computed_from: 'pricing_plan' | 'course_pricing' | 'none';
    outcome: 'extended' | 'expire_date_not_computed' | 'authz_failure';
    notes?: string | null;
    createdAt: Date;
}

const renewalAuditSchema = new Schema<IRenewalAudit>({
    enrollment_id: { type: Schema.Types.ObjectId, ref: 'Enrollment', required: true, index: true },
    student_id: { type: Schema.Types.ObjectId, ref: 'Profile', required: true, index: true },
    authenticated_user_id: { type: String, required: true, index: true },
    course_id: { type: Schema.Types.ObjectId, ref: 'Course' },
    payment_id: { type: String, required: true, index: true },
    razorpay_order_id: { type: String, required: true },
    old_expire_date: { type: Date, default: null },
    new_expire_date: { type: Date, default: null },
    renewal_base_date: { type: Date, required: true },
    amount: { type: Number, default: null },
    pricing_plan_id: { type: Schema.Types.ObjectId, ref: 'PricingPlan', default: null },
    computed_from: { type: String, enum: ['pricing_plan', 'course_pricing', 'none'], required: true },
    outcome: { type: String, enum: ['extended', 'expire_date_not_computed', 'authz_failure'], required: true },
    notes: { type: String, default: null }
}, { timestamps: true });

const RenewalAudit = mongoose.model<IRenewalAudit>('RenewalAudit', renewalAuditSchema);
export default RenewalAudit;
