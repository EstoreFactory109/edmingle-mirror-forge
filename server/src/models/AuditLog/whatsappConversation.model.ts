import { Model, model, Schema, Types } from "mongoose";

/**
 * The WhatsApp assistant's memory of one number: the last few turns, whether a
 * person has taken over, and a change waiting for her YES.
 *
 * One row per phone. `turns` is capped (see MAX_TURNS) so a chatty number
 * cannot grow the document without bound; it is what the model sees as context
 * and what the team reads back when reviewing answers.
 */
export const MAX_TURNS = 20;

export interface IConversationTurn {
    role: "user" | "assistant";
    text: string;
    /** Tools the assistant called to write this answer. */
    tools?: string[];
    at: Date;
}

export interface IPendingProfileUpdate {
    due_date?: Date | null;
    pregnancy_stage?: string | null;
    trimester?: string | null;
    expires_at: Date;
}

export interface IWhatsappConversation {
    phone: string;
    student_id?: Types.ObjectId | null;
    turns: IConversationTurn[];
    /** Until then the assistant stays silent: a person is answering. */
    needs_human_until?: Date | null;
    handover_reason?: string | null;
    pending_update?: IPendingProfileUpdate | null;
    updatedAt?: Date;
}

const turnSchema = new Schema<IConversationTurn>({
    role: { type: String, enum: ["user", "assistant"], required: true },
    text: { type: String, default: "", maxLength: 4000 },
    tools: { type: [String], default: undefined },
    at: { type: Date, required: true }
}, { _id: false });

const whatsappConversationSchema: Schema<IWhatsappConversation> = new Schema(
    {
        phone: { type: String, required: true, unique: true },
        student_id: { type: Schema.Types.ObjectId, ref: "Profile", default: null },
        turns: { type: [turnSchema], default: [] },
        needs_human_until: { type: Date, default: null, index: true },
        handover_reason: { type: String, default: null, maxLength: 500 },
        pending_update: {
            type: new Schema({
                due_date: { type: Date, default: null },
                pregnancy_stage: { type: String, default: null },
                trimester: { type: String, default: null },
                expires_at: { type: Date, required: true }
            }, { _id: false }),
            default: null
        }
    },
    { timestamps: true, collection: "whatsapp_conversations" }
);

const WhatsappConversation: Model<IWhatsappConversation> =
    model<IWhatsappConversation>("WhatsappConversation", whatsappConversationSchema);

export default WhatsappConversation;
