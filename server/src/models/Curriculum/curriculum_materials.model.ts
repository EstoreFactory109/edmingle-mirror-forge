import {Model, model, Schema} from "mongoose"
import {ICurriculumMaterial} from "@/Types/Models.Types"

// Sub-schema for user display dates
const userDisplayDateSchema = new Schema({
    user_id: {
        type: Schema.Types.ObjectId,
        required: true,
        ref: "Profile"
    },
    display_date: {
        type: Date,
        required: true
    }
}, {
    _id: false // Don't create _id for sub-documents
})

const curriculumMaterialSchema: Schema<ICurriculumMaterial> = new Schema({
    section_id: {
        type: Schema.Types.ObjectId,
        required: true,
        ref: "CurriculumSection"
    },
    title: {
        type: String,
        required: true,
        trim: true,
        maxLength: [200, "Material title must be less than 200 characters long"]
    },
    description: {
        type: String,
        required: false,
        trim: true,
        maxLength: [1000, "Description must be less than 1000 characters long"]
    },
    type: {
        type: String,
        required: true,
        enum: ['video', 'document', 'quiz', 'assignment', 'reading', 'exercise', 'other'],
        trim: true
    },
    url: {
        type: String,
        required: false,
        trim: true,
        validate: {
            validator: function(v: string) {
                if (!v) return true; // Allow empty/null values
                return /^https?:\/\/.+/.test(v);
            },
            message: "URL must be a valid HTTP/HTTPS URL"
        }
    },
    content: {
        type: String,
        required: false,
        trim: true,
        maxLength: [5000, "Content must be less than 5000 characters long"]
    },
    is_required: {
        type: Boolean,
        required: true,
        default: false
    },
    material_order: {
        type: Number,
        required: true,
        default: 0,
        min: [0, "Material order cannot be negative"]
    },
    display: {
        type: String,
        required: true,
        enum: ['all', 'trainer', 'student', 'none'],
        default: 'all'
    },
    automate: {
        type: Boolean,
        required: true,
        default: false
    },
    schedule_date: {
        type: Date,
        required: function(this: any) {
            return this.automate === true;
        },
        default: undefined,
        validate: {
            validator: function(this: any, value: Date) {
                // If automate is true, schedule_date must be provided
                if (this.automate && !value) {
                    return false;
                }
                return true;
            },
            message: 'schedule_date is required when automate is true'
        }
    },
    user_display_dates: {
        type: [userDisplayDateSchema],
        required: false,
        default: []
    }
}, {
    timestamps: true
})

// Create indexes for better performance
curriculumMaterialSchema.index({ section_id: 1 })
curriculumMaterialSchema.index({ type: 1 })
curriculumMaterialSchema.index({ material_order: 1 })
curriculumMaterialSchema.index({ section_id: 1, material_order: 1 }, { unique: true })
curriculumMaterialSchema.index({ 'user_display_dates.user_id': 1 })
curriculumMaterialSchema.index({ 'user_display_dates.display_date': 1 })

const CurriculumMaterial: Model<ICurriculumMaterial> = model<ICurriculumMaterial>("CurriculumMaterial", curriculumMaterialSchema)

export default CurriculumMaterial
