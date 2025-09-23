import mongoose, { Schema, Document } from 'mongoose';
import { IEnrollment } from '../../Types/Models.Types';

// Enrollment Schema
const enrollmentSchema = new Schema<IEnrollment>({
    student_id: {
        type: Schema.Types.ObjectId,
        ref: 'Profile',
        required: true
    },
    batch_id: {
        type: Schema.Types.ObjectId,
        ref: 'Batch',
        required: true
    },
    pricing_plan_id: {
        type: Schema.Types.ObjectId,
        ref: 'PricingPlan',
        required: true
    },
    status: {
        type: String,
        required: true,
        default: 'pending',
        enum: ['pending', 'active', 'completed', 'cancelled', 'suspended']
    },
    payment_status: {
        type: String,
        required: true,
        default: 'pending',
        enum: ['pending', 'paid', 'failed', 'refunded']
    },
    payment_intent_id: {
        type: String,
        required: false
    },
    payment_id: {
        type: String,
        required: false
    }
}, {
    timestamps: true, // This automatically adds createdAt and updatedAt fields
    collection: 'enrollments'
});

// Indexes for better query performance
enrollmentSchema.index({ student_id: 1 });
enrollmentSchema.index({ batch_id: 1 });
enrollmentSchema.index({ pricing_plan_id: 1 });
enrollmentSchema.index({ status: 1 });
enrollmentSchema.index({ payment_status: 1 });
enrollmentSchema.index({ student_id: 1, batch_id: 1 }, { unique: true }); // Prevent duplicate enrollments

// Virtual for enrollment details
enrollmentSchema.virtual('enrollment_details', {
    ref: 'Batch',
    localField: 'batch_id',
    foreignField: '_id',
    justOne: true
});

// Virtual for student details
enrollmentSchema.virtual('student_details', {
    ref: 'Profile',
    localField: 'student_id',
    foreignField: '_id',
    justOne: true
});

// Virtual for pricing plan details
enrollmentSchema.virtual('pricing_plan_details', {
    ref: 'PricingPlan',
    localField: 'pricing_plan_id',
    foreignField: '_id',
    justOne: true
});

// Ensure virtual fields are serialized
enrollmentSchema.set('toJSON', { virtuals: true });
enrollmentSchema.set('toObject', { virtuals: true });

// Pre-save middleware to validate enrollment
enrollmentSchema.pre('save', async function(next) {
    // Check if student is already enrolled in this batch
    const existingEnrollment = await (this.constructor as any).findOne({
        student_id: this.student_id,
        batch_id: this.batch_id,
        _id: { $ne: this._id }
    });

    if (existingEnrollment) {
        const error = new Error('Student is already enrolled in this batch');
        return next(error);
    }

    next();
});

// Static method to get enrollments by student
enrollmentSchema.statics.findByStudent = function(studentId: string) {
    return this.find({ student_id: studentId })
        .populate('batch_id')
        .populate('pricing_plan_id')
        .populate('student_id');
};

// Static method to get enrollments by batch
enrollmentSchema.statics.findByBatch = function(batchId: string) {
    return this.find({ batch_id: batchId })
        .populate('student_id')
        .populate('pricing_plan_id');
};

// Static method to get active enrollments
enrollmentSchema.statics.findActive = function() {
    return this.find({ status: 'active' })
        .populate('student_id')
        .populate('batch_id')
        .populate('pricing_plan_id');
};

// Instance method to activate enrollment
enrollmentSchema.methods.activate = function() {
    this.status = 'active';
    return this.save();
};

// Instance method to complete enrollment
enrollmentSchema.methods.complete = function() {
    this.status = 'completed';
    return this.save();
};

// Instance method to cancel enrollment
enrollmentSchema.methods.cancel = function() {
    this.status = 'cancelled';
    return this.save();
};

// Instance method to update payment status
enrollmentSchema.methods.updatePaymentStatus = function(status: string) {
    this.payment_status = status;
    return this.save();
};

// Create and export the model
const Enrollment = mongoose.model<IEnrollment>('Enrollment', enrollmentSchema);

export default Enrollment;
