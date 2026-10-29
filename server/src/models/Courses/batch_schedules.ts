import {Model, model, Schema} from "mongoose"
import {IBatchSchedule} from "@/Types/Models.Types"

const batchScheduleSchema: Schema<IBatchSchedule> = new Schema({
    batch_id: {
        type: Schema.Types.ObjectId,
        required: true,
        ref: "Batch"
    },
    day_of_week: {
        type: Number,
        required: true,
        min: [0, "Day of week must be between 0 and 6"],
        max: [6, "Day of week must be between 0 and 6"],
        validate: {
            validator: function(v: number) {
                return Number.isInteger(v) && v >= 0 && v <= 6;
            },
            message: "Day of week must be an integer between 0 (Sunday) and 6 (Saturday)"
        }
    },
    start_time: {
        type: String,
        required: true,
        validate: {
            validator: function(v: string) {
                return /^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/.test(v);
            },
            message: "Start time must be in HH:MM format (24-hour)"
        }
    },
    end_time: {
        type: String,
        required: true,
        validate: {
            validator: function(v: string) {
                if (!/^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/.test(v)) {
                    return false;
                }
                // Check if end time is after start time
                const startTime = this.start_time;
                if (startTime) {
                    const [startHour, startMin] = startTime.split(':').map(Number);
                    const [endHour, endMin] = v.split(':').map(Number);
                    const startMinutes = startHour * 60 + startMin;
                    const endMinutes = endHour * 60 + endMin;
                    return endMinutes > startMinutes;
                }
                return true;
            },
            message: "End time must be in HH:MM format (24-hour) and after start time"
        }
    },
    emailforTheMeeting:{
        type: String,
        required: false,
    },
    webinar_link: {
        type: String,
        required: false,
        trim: true,
        validate: {
            validator: function(v: string) {
                if (!v) return true;
                return /^https?:\/\/.+/i.test(v);
            },
            message: "Webinar link must be a valid URL"
        }
    },
    webinar_link_mode: {
        // What `webinar_link` points at:
        //   'single'   -> the webinar itself (a WebinarJam registration URL)
        //   'multiple' -> a page that lists several webinar links for this slot
        // The two live under different base URLs, and a WhatsApp URL button has a
        // FIXED base baked into the approved template, so each mode needs its own
        // template. Documents without this field are treated as 'single'
        // (previous behaviour).
        type: String,
        enum: ['single', 'multiple'],
        default: 'single'
    },
    trial_webinar_link: {
        // Optional alternate link for students still inside the paid ₹99 first week.
        // If absent, the regular webinar_link is sent to everyone.
        type: String,
        required: false,
        trim: true,
        validate: {
            validator: function(v: string) {
                if (!v) return true;
                return /^https?:\/\/.+/i.test(v);
            },
            message: "Trial webinar link must be a valid URL"
        }
    },
    trial_webinar_link_mode: {
        // Same meaning as webinar_link_mode, but for trial_webinar_link.
        type: String,
        enum: ['single', 'multiple'],
        default: 'single'
    }
}, {
    timestamps: { createdAt: true, updatedAt: false } // Only track creation time
})

// Create compound unique index to prevent duplicate schedules for same batch and day
batchScheduleSchema.index({ batch_id: 1, day_of_week: 1 }, { unique: true })

// Create individual indexes for better query performance
batchScheduleSchema.index({ batch_id: 1 })
batchScheduleSchema.index({ day_of_week: 1 })

const BatchSchedule: Model<IBatchSchedule> = model<IBatchSchedule>("BatchSchedule", batchScheduleSchema)

export default BatchSchedule
