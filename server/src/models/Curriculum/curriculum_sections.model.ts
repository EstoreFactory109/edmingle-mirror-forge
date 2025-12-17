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
        enum: ['all', 'trainer', 'student', 'none'],
        default: 'all'
    },
    automation: {
        type: Boolean,
        required: false,
        default: false
    },
    automation_period: {
        type: String,
        required: false,
        enum: ['days', 'months'],
        default: undefined
    },
    automation_days: {
        type: [String],
        required: false,
        default: undefined
    },
    automation_months: {
        type: [Date],
        required: false,
        default: undefined
    },
    automation_start_day: {
        type: String,
        required: false,
        default: undefined
    },
    automation_end_day: {
        type: String,
        required: false,
        default: undefined
    },
    automation_start_date: {
        type: Date,
        required: false,
        default: undefined
    },
    automation_end_date: {
        type: Date,
        required: false,
        default: undefined
    },
    automation_type: {
        type: String,
        required: false,
        enum: ['automatic_suggestions', 'video_schedules_for_trainers', 'monthly_schedule'],
        default: undefined
    },
    materialSelected: {
        type: [{
            userId: {
                type: Schema.Types.ObjectId,
                required: true,
                ref: "Profile"
            },
            materialId: {
                type: Schema.Types.ObjectId,
                required: true,
                ref: "CurriculumMaterial"
            }
        }],
        required: false,
        default: [],
        validate: {
            validator: function(this: any, value: any) {
                // For update operations using $push/$pull, we don't have document context
                // The validation is handled at the application level in the repository
                if (!this || !this.automation_type) {
                    return true;
                }
                
                // Only allow data if automation_type is 'automatic_suggestions'
                if (value && value.length > 0) {
                    return this.automation_type === 'automatic_suggestions';
                }
                // Allow empty/undefined values
                return true;
            },
            message: 'materialSelected can only be set when automation_type is automatic_suggestions'
        }
    },
    // Tracks when materialSelected was last updated (separate from section updatedAt)
    // This is used to determine if selections are from a previous period
    materialSelectedUpdatedAt: {
        type: Date,
        required: false,
        default: undefined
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
