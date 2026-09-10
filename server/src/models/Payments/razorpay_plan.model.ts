import { Model, model, Schema } from "mongoose";
import { IRazorpayPlan } from "@/Types/Models.Types";

/**
 * Cache of Razorpay Plans.
 *
 * Plans are immutable and one per price point, so creating one per checkout
 * would accumulate thousands of identical plans and burn API rate limit for
 * nothing.
 *
 * Keyed on the AMOUNT rather than the course: two courses at the same monthly
 * price share a plan harmlessly, and a price change simply creates a new plan
 * while existing mandates keep billing the old one — which is the correct
 * behaviour, since a customer's mandate should not silently reprice.
 */
const razorpayPlanSchema: Schema<IRazorpayPlan> = new Schema({
    amount_paise: { type: Number, required: true },
    currency: { type: String, required: true, default: "INR", uppercase: true },
    period: { type: String, required: true, default: "monthly" },
    interval: { type: Number, required: true, default: 1 },
    razorpay_plan_id: { type: String, required: true, unique: true },
    item_name: { type: String, default: "" },
    course_id: { type: Schema.Types.ObjectId, ref: "Course", default: null }
}, { timestamps: { createdAt: true, updatedAt: false } });

razorpayPlanSchema.index(
    { amount_paise: 1, currency: 1, period: 1, interval: 1 },
    { unique: true }
);

const RazorpayPlan: Model<IRazorpayPlan> = model<IRazorpayPlan>("RazorpayPlan", razorpayPlanSchema);

export default RazorpayPlan;
