import {Model, model, Schema} from "mongoose"
import {ICategory} from "@/Types/Models.Types"

const categorySchema: Schema<ICategory> = new Schema({
    name: {
        type: String,
        required: true,
        trim: true,
        maxLength: [100, "Category name must be less than 100 characters long"]
    },
    description: {
        type: String,
        required: false,
        trim: true,
        maxLength: [500, "Description must be less than 500 characters long"]
    },
    courses: [{
        type: Schema.Types.ObjectId,
        ref: "Course"
    }]
}, {
    timestamps: true
})

// Create indexes for better performance
categorySchema.index({ name: 1 }, { unique: true })

const Category: Model<ICategory> = model<ICategory>("Category", categorySchema)

export default Category
