import { Model, model, Schema, Types } from "mongoose";

export interface IPartnerYogaSend {
    student_id: Types.ObjectId;
    course_id: Types.ObjectId;
    batch_id: Types.ObjectId;
    phone: string;
    sunday_key: number; // YYYYMMDD of the Sunday, in IST
    routine: 1 | 2;
    sent_at: Date;
}

/**
 * One row per Sunday Partner Yoga message. Doubles as the dedupe claim (unique
 * per student per Sunday, so a second tick, a second toggled course or a second
 * replica can't send twice) and as the history that decides which routine a
 * student gets next. Not WhatsappLog: that collection is wiped every Sunday.
 */
const partnerYogaSendSchema = new Schema<IPartnerYogaSend>({
    student_id: { type: Schema.Types.ObjectId, ref: "Profile", required: true },
    course_id: { type: Schema.Types.ObjectId, ref: "Course", required: true },
    batch_id: { type: Schema.Types.ObjectId, ref: "Batch", required: true },
    phone: { type: String, required: true },
    sunday_key: { type: Number, required: true },
    routine: { type: Number, enum: [1, 2], required: true },
    sent_at: { type: Date, default: () => new Date() }
}, { collection: "partner_yoga_sends" });

partnerYogaSendSchema.index({ student_id: 1, sunday_key: 1 }, { unique: true });

const PartnerYogaSend: Model<IPartnerYogaSend> =
    model<IPartnerYogaSend>("PartnerYogaSend", partnerYogaSendSchema);

export default PartnerYogaSend;
