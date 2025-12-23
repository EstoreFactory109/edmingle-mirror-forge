import { Model, model, Schema, Document, Types } from "mongoose";

// Interface for individual selection entry
export interface IMaterialSelectionEntry {
    materialId: Types.ObjectId;
    selectedAt: Date;
}

// Interface for the main document
export interface IUserMaterialSelectionHistory extends Document {
    _id: string;
    userId: Types.ObjectId;
    sectionId: Types.ObjectId;
    selections: IMaterialSelectionEntry[];
    createdAt?: Date;
    updatedAt?: Date;
}

// Schema for individual selection entry
const materialSelectionEntrySchema = new Schema<IMaterialSelectionEntry>({
    materialId: {
        type: Schema.Types.ObjectId,
        required: true,
        ref: "CurriculumMaterial"
    },
    selectedAt: {
        type: Date,
        required: true,
        default: Date.now
    }
}, { _id: false });

// Main schema for tracking user material selection history
const userMaterialSelectionHistorySchema = new Schema<IUserMaterialSelectionHistory>({
    userId: {
        type: Schema.Types.ObjectId,
        required: true,
        ref: "Profile",
        index: true
    },
    sectionId: {
        type: Schema.Types.ObjectId,
        required: true,
        ref: "CurriculumSection",
        index: true
    },
    selections: {
        type: [materialSelectionEntrySchema],
        required: true,
        default: []
    }
}, {
    timestamps: true
});

// Compound index for efficient lookup by user and section
userMaterialSelectionHistorySchema.index({ userId: 1, sectionId: 1 }, { unique: true });

const UserMaterialSelectionHistory: Model<IUserMaterialSelectionHistory> = model<IUserMaterialSelectionHistory>(
    "UserMaterialSelectionHistory",
    userMaterialSelectionHistorySchema
);

export default UserMaterialSelectionHistory;

