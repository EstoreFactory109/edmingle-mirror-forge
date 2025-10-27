import {Model, model, Schema} from "mongoose"
import {ICurriculumSection} from "@/Types/Models.Types"

const curriculumSectionSchema: Schema<ICurriculumSection> = new Schema({
    curriculum_id: {
        type: Schema.Types.ObjectId,
        required: true,
        ref: "Curriculum"
    },
    name: {
        type: String,
        required: true,
        trim: true,
        maxLength: [200, "Section name must be less than 200 characters long"]
    },
    description: {
        type: String,
        required: false,
        trim: true,
        maxLength: [1000, "Description must be less than 1000 characters long"]
    },
    is_prerequisite: {
        type: Boolean,
        required: true,
        default: false
    },
    section_order: {
        type: Number,
        required: true,
        default: 0,
        min: [0, "Section order cannot be negative"]
    },
    materials:[{
        type: Schema.Types.ObjectId,
        ref: "CurriculumMaterial"
    }],
    display: {
        type: String,
        required: true,
        enum: ['all', 'trainer', 'none'],
        default: 'all'
    }
}, {
    timestamps: true
})

// Create indexes for better performance
curriculumSectionSchema.index({ curriculum_id: 1 })
curriculumSectionSchema.index({ section_order: 1 })
curriculumSectionSchema.index({ curriculum_id: 1, section_order: 1 }, { unique: true })

const CurriculumSection: Model<ICurriculumSection> = model<ICurriculumSection>("CurriculumSection", curriculumSectionSchema)

export default CurriculumSection
