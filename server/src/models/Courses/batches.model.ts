import {Model, model, Schema} from "mongoose"
import {IBatch} from "@/Types/Models.Types"

const batchSchema: Schema<IBatch> = new Schema({
    course_id: {
        type: Schema.Types.ObjectId,
        required: true,
        ref: "Course"
    },
    title: {
        type: String,
        required: true,
        trim: true,
        maxLength: [200, "Batch title must be less than 200 characters long"]
    },
    start_date: {
        type: Date,
        required: true,
        validate: {
            validator: function(v: Date) {
                return v > new Date(); // Start date should be in the future
            },
            message: "Start date must be in the future"
        }
    },
    end_date: {
        type: Date,
        required: true,
        validate: {
            validator: function(v: Date) {
                return v > this.start_date; // End date should be after start date
            },
            message: "End date must be after start date"
        }
    },
    max_students: {
        type: Number,
        required: true,
        min: [1, "Maximum students must be at least 1"],
        max: [1000, "Maximum students cannot exceed 1000"]
    },
    students: {
        type: [Schema.Types.ObjectId],
        required: false,
        ref: "Profile"
    },
    trainer_id: {
        type: Schema.Types.ObjectId,
        required: false,
        ref: "Profile"
    },
    schedule: {
        type: String,
        required: false,
        trim: true,
        maxLength: [500, "Schedule description must be less than 500 characters long"]
    },
    zoom_meeting_id: {
        type: String,
        required: false,
        trim: true
    },
    zoom_meeting_password: {
        type: String,
        required: false,
        trim: true
    },
    zoom_recurring_meeting_id: {
        type: String,
        required: false,
        trim: true
    },
    zoom_recurring_meeting_settings: {
        type: Schema.Types.Mixed,
        required: false
    },
    zoom_join_url: {
        type: String,
        required: false,
        trim: true,
        validate: {
            validator: function(v: string) {
                if (!v) return true; // Allow empty/null values
                return /^https?:\/\/.+\.zoom\.us\/j\/.+$/i.test(v);
            },
            message: "Zoom join URL must be a valid Zoom meeting URL"
        }
    },
    zoom_start_url: {
        type: String,
        required: false,
        trim: true,
        validate: {
            validator: function(v: string) {
                if (!v) return true; // Allow empty/null values
                return /^https?:\/\/.+\.zoom\.us\/s\/.+$/i.test(v);
            },
            message: "Zoom start URL must be a valid Zoom meeting start URL"
        }
    }
}, {
    timestamps: true
})

// Create indexes for better performance
batchSchema.index({ course_id: 1 })
batchSchema.index({ trainer_id: 1 })
batchSchema.index({ start_date: 1 })
batchSchema.index({ end_date: 1 })
batchSchema.index({ is_published: 1 })

const Batch: Model<IBatch> = model<IBatch>("Batch", batchSchema)

export default Batch
