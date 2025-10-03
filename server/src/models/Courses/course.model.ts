import {Model, model, Schema} from "mongoose"
import {ICourse} from "@/Types/Models.Types"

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
        enum: ['live', 'video'],
        default: 'live'
    },
    price: {
        type: Number,
        required: true,
        min: [0, "Price must be non-negative"],
        default: 0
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

const Course: Model<ICourse> = model<ICourse>("Course", courseSchema)

export default Course
