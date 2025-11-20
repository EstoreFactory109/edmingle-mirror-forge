import {Model, model, Schema} from "mongoose"
import {ICurriculum} from "@/Types/Models.Types"

const curriculumSchema: Schema<ICurriculum> = new Schema({
    course_id: {
        type: Schema.Types.ObjectId,
        required: true,
        ref: "Course"
    },
    name: {
        type: String,
        required: true,
        trim: true,
        maxLength: [200, "Curriculum name must be less than 200 characters long"]
    },
    created_from: {
        type: String,
        required: false,
        trim: true,
        maxLength: [100, "Created from must be less than 100 characters long"]
    },
    sections:[{
        type: Schema.Types.ObjectId,
        ref: "CurriculumSection"
    }],
    sections_count: {
        type: Number,
        required: true,
        default: 0,
        min: [0, "Sections count cannot be negative"]
    },
    display: {
        type: String,
        required: true,
        enum: ['all', 'trainer', 'student', 'none'],
        default: 'all'
    }
}, {
    timestamps: true
})

// Create indexes for better performance
curriculumSchema.index({ course_id: 1 })
curriculumSchema.index({ name: 1 })

const Curriculum: Model<ICurriculum> = model<ICurriculum>("Curriculum", curriculumSchema)

export default Curriculum
