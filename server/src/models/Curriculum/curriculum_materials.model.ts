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
    schedule_week_interval: {
        // Day-wise only: show every Nth week (1 = every week). Weeks are
        // counted from the week of schedule_anchor_date, e.g. interval 2 with
        // anchors one week apart makes two materials alternate.
        type: Number,
        required: false,
        default: 1,
        min: [1, 'Week interval must be at least 1'],
        max: [12, 'Week interval cannot exceed 12']
    },
    schedule_anchor_date: {
        // Day-wise only: any date in a week in which the material shows.
        // Ignored when schedule_week_interval is 1.
        type: Date,
        required: false,
        default: undefined
    },
    user_display_dates: {
        type: [userDisplayDateSchema],
        required: false,
        default: []
    },

    // ---- webinar_schedules_for_students -------------------------------------
    // Kept deliberately separate from automate/schedule_type/schedule_date/
    // schedule_days above, which drive DASHBOARD visibility for
    // video_schedules_for_trainers. These fields drive a WhatsApp SEND instead:
    // nothing below is read by displayFilter, and `automate` is never set for a
    // webinar material, so the two automations cannot interfere.
    webinar_link: {
        // The webinar URL sent to students. Its absence is the safety interlock:
        // the cron skips (and warns about) any material without one, so a section
        // switched between automation types can never send a stale link.
        type: String,
        required: false,
        trim: true,
        validate: {
            validator: function(v: string) {
                if (!v) return true; // Allow empty/null values
                return /^https?:\/\/.+/i.test(v);
            },
            message: "Webinar link must be a valid URL"
        }
    },
    webinar_link_mode: {
        // 'single'   -> webinar_link is the webinar itself (WebinarJam registration URL)
        // 'multiple' -> webinar_link is a page listing several webinars for the slot
        // Decides which MSG91 template / button base the send uses.
        type: String,
        enum: ['single', 'multiple'],
        required: false,
        default: 'single'
    },
    webinar_schedule_type: {
        // 'date' = one-off calendar date (sends once, on that IST day)
        // 'day'  = recurring weekday(s) (sends every matching IST weekday)
        type: String,
        enum: ['date', 'day'],
        required: false,
        default: 'date'
    },
    webinar_schedule_date: {
        type: Date,
        required: false,
        default: undefined
    },
    webinar_schedule_days: {
        // Weekdays (IST) on which a day-wise webinar link is sent
        type: [String],
        required: false,
        default: [],
        validate: {
            validator: function(value: string[]) {
                const validDays = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];
                if (value && value.some((day: string) => !validDays.includes(day))) {
                    return false;
                }
                return true;
            },
            message: 'webinar_schedule_days must contain valid lowercase weekday names'
        }
    },
    webinar_sent_date: {
        // IST calendar day (YYYYMMDD) of the most recent send. Together with
        // webinar_sent_student_ids this makes each 15-minute tick idempotent and
        // lets a partially-failed batch retry only the students that failed.
        type: Number,
        required: false,
        default: undefined
    },
    webinar_sent_student_ids: {
        // Students already sent to on webinar_sent_date. Treated as empty
        // whenever webinar_sent_date is not today (IST), so it resets daily.
        type: [Schema.Types.ObjectId],
        ref: "Profile",
        required: false,
        default: []
    },
    webinar_sent_keys: {
        // Fine-grained send ledger for batch-timed datewise sends.
        // Format: `${YYYYMMDD}:${studentId}:${offset}` where offset is 30 or 15.
        // Reset whenever webinar_sent_date is not today.
        type: [String],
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
