import { Model, model, Schema } from "mongoose";

export interface ICourseShareLink {
    token: string;
    course_id: Schema.Types.ObjectId;
    created_by?: Schema.Types.ObjectId;
    active: boolean;
    click_count: number;
    last_clicked_at?: Date | null;
    createdAt?: Date;
    updatedAt?: Date;
}

const courseShareLinkSchema = new Schema<ICourseShareLink>({
    token: { type: String, required: true, unique: true, index: true },
    course_id: { type: Schema.Types.ObjectId, ref: "Course", required: true, index: true },
    created_by: { type: Schema.Types.ObjectId, ref: "Profile", required: false },
    active: { type: Boolean, required: true, default: true, index: true },
    click_count: { type: Number, required: true, default: 0 },
    last_clicked_at: { type: Date, default: null }
}, { timestamps: true });

courseShareLinkSchema.index({ course_id: 1, active: 1 });

const CourseShareLink: Model<ICourseShareLink> = model<ICourseShareLink>("CourseShareLink", courseShareLinkSchema);

export default CourseShareLink;
