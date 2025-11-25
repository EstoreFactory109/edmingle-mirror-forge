import {Model, model, Schema} from "mongoose"
import {ISubBatch} from "@/Types/Models.Types"

const subBatchSchema: Schema<ISubBatch> = new Schema({
    batchId: {
        type: Schema.Types.ObjectId,
        required: true,
        ref: "Batch"
    },
    startDate: {
        type: Date,
        required: true,
        validate: {
            validator: function(v: Date) {
                // For update operations, skip validation if value hasn't changed
                if (this.isModified && !this.isModified('startDate')) {
                    return true;
                }
                
                // Skip validation during updates if subBatch already exists
                if (this._id && !this.isNew) {
                    return true;
                }
                
                const now = new Date();
                
                // Convert both dates to YYYY-MM-DD format for comparison
                const startDateStr = v.toISOString().split('T')[0];
                const todayStr = now.toISOString().split('T')[0];
                
                return startDateStr >= todayStr; // Allow today or future dates
            },
            message: "Start date must be today or in the future"
        }
    },
    endDate: {
        type: Date,
        required: true,
        validate: {
            validator: function(v: Date) {
                return v > this.startDate; // End date should be after start date
            },
            message: "End date must be after start date"
        }
    },
    studentId: {
        type: [Schema.Types.ObjectId],
        required: false,
        default: [],
        ref: "Profile"
    },
    schedule: {
        type: [Schema.Types.ObjectId],
        required: false,
        default: [],
        ref: "BatchSchedule"
    }
}, {
    timestamps: true
})

// Create indexes for better performance
subBatchSchema.index({ batchId: 1 })
subBatchSchema.index({ startDate: 1 })
subBatchSchema.index({ endDate: 1 })

const SubBatch: Model<ISubBatch> = model<ISubBatch>("SubBatch", subBatchSchema)

export default SubBatch

