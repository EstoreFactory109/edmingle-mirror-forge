import { Model, model, Schema, Types } from "mongoose";

/**
 * Where one WhatsApp number is in the funnel: the quiz on WhatsApp, then
 * language, batch time, plan, payment link, and the address after payment.
 *
 * One row per phone. A finished or abandoned session is replaced when the
 * number starts again, so the row is always "the current attempt".
 */
export type WhatsappFunnelStep =
    | "program"
    | "name"
    | "due_date"
    | "question"
    | "language"
    | "batch"
    | "confirm"
    | "awaiting_payment"
    | "address"
    | "done";

export interface IWhatsappFunnelSession {
    phone: string;
    /** Null only while she is choosing a program. */
    funnel_id: Types.ObjectId | null;
    funnel_slug: string | null;
    step: WhatsappFunnelStep;
    /** Index into the funnel's quiz questions while step is "question". */
    question_index: number;
    name?: string | null;
    /** Keyed exactly as the website sends them: question id -> option id, plus week / due_date. */
    answers: Record<string, unknown>;
    language_option_id?: string | null;
    course_id?: Types.ObjectId | null;
    batch_option_id?: string | null;
    profile_id?: Types.ObjectId | null;
    lead_id?: Types.ObjectId | null;
    local_subscription_id?: Types.ObjectId | null;
    payment_link?: string | null;
    paid_at?: Date | null;
    /** Short flow: when the plan went out; the payment link follows 5 minutes later. */
    offer_sent_at?: Date | null;
    /** Short flow: when the payment link went out (by itself or because she said YES), so it is sent once. */
    go_ahead_sent_at?: Date | null;
    /** Short flow: when the introduction class went to her because she had not paid 30 minutes after the link. */
    intro_followup_sent_at?: Date | null;
    /** Questions she asked that went to the model (capped per session). */
    qa_count?: number;
    /** The last question she asked and what the model answered (null: given the support number), for the team to review. */
    last_question?: string | null;
    last_answer?: string | null;
    /** Times the current question was answered with something we could not read. */
    misses: number;
    updatedAt?: Date;
    createdAt?: Date;
}

const whatsappFunnelSessionSchema: Schema<IWhatsappFunnelSession> = new Schema(
    {
        phone: { type: String, required: true, unique: true },
        funnel_id: { type: Schema.Types.ObjectId, ref: "Funnel", default: null },
        funnel_slug: { type: String, default: null },
        step: {
            type: String, required: true,
            enum: ["program", "name", "due_date", "question", "language", "batch", "confirm", "awaiting_payment", "address", "done"]
        },
        question_index: { type: Number, default: 0 },
        name: { type: String, default: null, maxLength: 120 },
        answers: { type: Schema.Types.Mixed, default: {} },
        language_option_id: { type: String, default: null },
        course_id: { type: Schema.Types.ObjectId, ref: "Course", default: null },
        batch_option_id: { type: String, default: null },
        profile_id: { type: Schema.Types.ObjectId, ref: "Profile", default: null, index: true },
        lead_id: { type: Schema.Types.ObjectId, ref: "FunnelLead", default: null },
        local_subscription_id: { type: Schema.Types.ObjectId, default: null },
        payment_link: { type: String, default: null },
        paid_at: { type: Date, default: null },
        offer_sent_at: { type: Date, default: null },
        go_ahead_sent_at: { type: Date, default: null },
        intro_followup_sent_at: { type: Date, default: null },
        qa_count: { type: Number, default: 0 },
        last_question: { type: String, default: null, maxLength: 1000 },
        last_answer: { type: String, default: null, maxLength: 1000 },
        misses: { type: Number, default: 0 }
    },
    { timestamps: true, minimize: false, collection: "whatsapp_funnel_sessions" }
);
whatsappFunnelSessionSchema.index({ step: 1, go_ahead_sent_at: 1, offer_sent_at: 1 });

const WhatsappFunnelSession: Model<IWhatsappFunnelSession> =
    model<IWhatsappFunnelSession>("WhatsappFunnelSession", whatsappFunnelSessionSchema);

export default WhatsappFunnelSession;
