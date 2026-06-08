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
    schedule_type: {
        // 'date' = fixed calendar date (visible for the 48h window starting that day)
        // 'day'  = recurring weekday(s) (visible every matching weekday, midnight to midnight IST)
        type: String,
        enum: ['date', 'day'],
        required: false,
        default: 'date'
    },
    schedule_date: {
        type: Date,
        required: function(this: any) {
            // Only date-type automation needs a schedule_date;
            // day-type automation uses schedule_days instead
            return this.automate === true && this.schedule_type !== 'day';
        },
        default: undefined,
        validate: {
            validator: function(this: any, value: Date) {
                // If automate is true (and not day-wise), schedule_date must be provided
                if (this.automate && this.schedule_type !== 'day' && !value) {
                    return false;
                }
                return true;
            },
            message: 'schedule_date is required when automate is true'
        }
    },
    schedule_days: {
        // Weekdays (IST) on which a day-wise scheduled material is visible
        type: [String],
        required: false,
        default: [],
        validate: {
            validator: function(this: any, value: string[]) {
                const validDays = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];
                if (value && value.some((day: string) => !validDays.includes(day))) {
                    return false;
                }
                // Day-wise automation needs at least one weekday
                if (this.automate && this.schedule_type === 'day' && (!value || value.length === 0)) {
                    return false;
                }
                return true;
            },
            message: 'schedule_days must contain valid weekday names and at least one day is required for day-wise automation'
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
