import {Model, model, Schema} from "mongoose"
import {IBatch, IBatchRecording} from "@/Types/Models.Types"
import { addStudentToBatchClasses, removeStudentFromBatchClasses } from "@/services/PermanentClass/permanentClassMembership.service"

// Sub-schema for batch recordings
const batchRecordingSchema = new Schema({
    recording_url: {
        type: String,
        required: true,
        trim: true
    },
    recording_password: {
        type: String,
        required: false,
        trim: true
    },
    recorded_at: {
        type: Date,
        required: true,
        default: Date.now
    },
    expires_at: {
        type: Date,
        required: true,
        // Default expiry is 36 hours from recording time
        default: function() {
            return new Date(Date.now() + 36 * 60 * 60 * 1000);
        }
    }
}, { _id: true });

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
                // For update operations, skip validation if value hasn't changed
                if (this.isModified && !this.isModified('start_date')) {
                    return true;
                }
                
                // Skip validation during updates if batch already exists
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
        type: [Schema.Types.ObjectId],
        required: false,
        ref: "BatchSchedule"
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
    zoom_join_url: {
        type: String,
        required: false,
        trim: true,
        validate: {
            validator: function(v: string) {
                if (!v) return true; // Allow empty/null values
                return /^https?:\/\/.+\.zoom\.us\/j\/.+$/i.test(v)
                    || /^https:\/\/meet\.google\.com\/[a-z0-9-]+(\?.*)?$/i.test(v);
            },
            message: "Join URL must be a valid Zoom or Google Meet meeting URL"
        }
    },
    zoom_start_url: {
        type: String,
        required: false,
        trim: true,
        validate: {
            validator: function(v: string) {
                if (!v) return true; // Allow empty/null values
                // Google Meet has no separate host link: the start URL is the same meet.google.com URL.
                return /^https?:\/\/.+\.zoom\.us\/s\/.+$/i.test(v)
                    || /^https:\/\/meet\.google\.com\/[a-z0-9-]+(\?.*)?$/i.test(v);
            },
            message: "Start URL must be a valid Zoom start URL or Google Meet meeting URL"
        }
    },
    // Legacy fields - kept for backward compatibility during migration
    zoom_meeting_recording_url: {
        type: String,
        required: false,
        trim: true
    },
    zoom_meeting_recording_password: {
        type: String,
        required: false,
        trim: true
    },
    // New recordings array - stores multiple recordings with expiry
    recordings: {
        type: [batchRecordingSchema],
        required: false,
        default: []
    }
}, {
    timestamps: true
})

// Create indexes for better performance
batchSchema.index({ course_id: 1 })
batchSchema.index({ trainer_id: 1 })
batchSchema.index({ start_date: 1 })
batchSchema.index({ end_date: 1 })

// Event trigger: batch student changes go through findByIdAndUpdate (whole `students` array
// replaced). Capture the old roster, then after the update add any NEWLY-added students to
// permanent classes targeting this batch. (Removals are reconciled by the weekly backstop.)
batchSchema.pre('findOneAndUpdate', async function (this: any) {
    try {
        const existing = await this.model.findOne(this.getQuery()).select('students').lean();
        this.setOptions({ _prevStudents: (existing?.students || []).map((s: any) => String(s)) });
    } catch {
        this.setOptions({ _prevStudents: [] });
    }
});
batchSchema.post('findOneAndUpdate', function (this: any, doc: any) {
    if (!doc) return;
    const prev: string[] = this.getOptions?.()?._prevStudents || [];
    const prevSet = new Set(prev);
    const current = (doc.students || []).map((s: any) => String(s));
    const currentSet = new Set(current);
    const added = current.filter((id: string) => !prevSet.has(id));
    for (const studentId of added) {
        addStudentToBatchClasses(studentId, doc._id).catch(() => { /* logged inside */ });
    }
    // Students removed from the batch → drop them from batch-mode permanent classes in real time.
    const removed = prev.filter((id: string) => !currentSet.has(id));
    for (const studentId of removed) {
        removeStudentFromBatchClasses(studentId, doc._id).catch(() => { /* logged inside */ });
    }
});

const Batch: Model<IBatch> = model<IBatch>("Batch", batchSchema)

export default Batch
