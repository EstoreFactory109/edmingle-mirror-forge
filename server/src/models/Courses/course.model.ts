import {Model, model, Schema} from "mongoose"
import {ICourse, IPricing} from "@/Types/Models.Types"


const PricingSchema: Schema<IPricing> = new Schema({
    duration: {
        type: Number,
        required: true,
        min: [1, "Duration must be at least 1"],
        max: [365, "Duration cannot exceed 365"]
    },
    durationType: {
        type: String,
        required: true,
        enum: ['daily', 'weekly', 'monthly'],
        default: 'monthly'
    },
    amount: {
        type: Number,
        required: true,
        min: [0, "Amount must be non-negative"]
    }
})

const courseSchema: Schema<ICourse> = new Schema({
    title: {
        type: String,
        required: true,
        trim: true,
        maxLength: [200, "Course title must be less than 200 characters long"]
    },
    description: {
        type: String,
        required: true,
        trim: true,
        maxLength: [2000, "Description must be less than 2000 characters long"]
    },
    image_url: {
        type: String,
        required: false,
        trim: true,
        validate: {
            validator: function(v: string) {
                if (!v) return true; // Allow empty/null values
                return /^https?:\/\/.+\.(jpg|jpeg|png|gif|webp)$/i.test(v);
            },
            message: "Image URL must be a valid URL ending with an image extension"
        }
    },
    duration_hours: {
        type: Number,
        required: true,
        min: [1, "Duration must be at least 1 hour"],
        max: [1000, "Duration cannot exceed 1000 hours"]
    },
    created_by: {
        type: Schema.Types.ObjectId,
        required: false,
        ref: "Profile"
    },
    category: {
        type: Schema.Types.ObjectId,
        required: false,
        ref: "Category"
    },
    is_published: {
        type: Boolean,
        required: true,
        default: false
    },
    hidden: {
        type: Boolean,
        required: true,
        default: false
    },
    hidden_from: {
        // Who a hidden course is hidden from (only meaningful when hidden === true):
        //   'all'      -> hidden from students & trainers (only admin can see)
        //   'students' -> hidden from students only (admins & trainers can see)
        //   'trainers' -> hidden from trainers only (admins & students can see)
        // Existing documents without this field are treated as 'all' (previous behaviour).
        type: String,
        enum: ['all', 'students', 'trainers'],
        default: 'all'
    },
    free_trial: {
        // When true, users can start a one-time 7-day free trial of this course.
        type: Boolean,
        required: true,
        default: false
    },
    partner_yoga_enabled: {
        // When true, paid students get the alternating Partner Yoga bonus on Sundays.
        type: Boolean,
        default: false
    },
    daily_video_reminder_enabled: {
        // When true, students get a WhatsApp reminder on each day a scheduled
        // video appears in this course (see dailyVideoReminderAutomation.service).
        type: Boolean,
        default: false
    },
    curriculums:{
        type: [Schema.Types.ObjectId],
        required: false,
        ref: "Curriculum"
    },
    trainers:{
        type: [Schema.Types.ObjectId],
        required: false,
        ref: "Profile"
    },
    types: {
        type: String,
        required: true,
        enum: ['live', 'video', 'webinar'],
        default: 'live'
    },
    price: {
        type: [PricingSchema],
        required: false,
        default: []
    },
    who_is_suitable_for: {
        type: String,
        required: false,
        trim: true,
        maxLength: [5000, "Who is it suitable for must be less than 5000 characters long"]
    },
    program_structure: {
        type: String,
        required: false,
        trim: true,
        maxLength: [10000, "Program structure must be less than 10000 characters long"]
    },
    intro_video_url: {
        // Optional YouTube link for an introduction video shown on the course
        // purchase page. Stored as the raw URL the admin enters.
        type: String,
        required: false,
        trim: true,
        validate: {
            validator: function(v: string) {
                if (!v) return true; // Allow empty/null values
                return /^https?:\/\/(www\.)?(youtube\.com\/(watch\?.*v=|embed\/|shorts\/|live\/)|youtu\.be\/).+/i.test(v);
            },
            message: "Introduction video URL must be a valid YouTube link"
        }
    }
}, {
    timestamps: true
})

// Create indexes for better performance
courseSchema.index({ title: 1 })
courseSchema.index({ created_by: 1 })
courseSchema.index({ category: 1 })
courseSchema.index({ is_published: 1 })
courseSchema.index({ types: 1 })
courseSchema.index({ hidden: 1 })

const Course: Model<ICourse> = model<ICourse>("Course", courseSchema)

export default Course
