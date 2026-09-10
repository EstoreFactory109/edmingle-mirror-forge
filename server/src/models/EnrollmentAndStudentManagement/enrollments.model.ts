import mongoose, { Schema, Document } from 'mongoose';
import { IEnrollment } from '../../Types/Models.Types';
import { addStudentToCourseClasses, removeStudentFromCourseClasses } from '@/services/PermanentClass/permanentClassMembership.service';

// Enrollment Schema
const enrollmentSchema = new Schema<IEnrollment>({
    student_id: {
        type: Schema.Types.ObjectId,
        ref: 'Profile',
        required: true
    },
    course_id: {
        type: Schema.Types.ObjectId,
        ref: 'Course',
        required: true
    },
    pricing_plan_id: {
        type: Schema.Types.ObjectId,
        ref: 'PricingPlan',
        required: false
    },
    status: {
        type: String,
        required: true,
        default: 'pending',
        enum: ['pending', 'active', 'completed', 'cancelled', 'suspended', 'inactive']
    },
    payment_status: {
        type: String,
        required: true,
        default: 'pending',
        enum: ['pending', 'paid', 'failed', 'refunded', 'unpaid']
    },
    payment_intent_id: {
        type: String,
        required: false
    },
    payment_id: {
        type: String,
        required: false
    },
    expire_date: {
        type: Date,
        required: false
    },
    // ---- recurring billing ------------------------------------------------
    // Set when this enrollment is funded by a UPI Autopay mandate.
    razorpay_subscription_id: {
        type: String,
        required: false
        // Indexed below, as a named partial-unique index. Declaring `index: true`
        // here too would auto-generate a second index with the SAME default name
        // and different options, which the server rejects outright.
    },
    /**
     * How this enrollment gets paid for.
     *
     * 'recurring' suppresses the manual renewal-reminder automations: a
     * mandate customer must not receive "your course expired, renew now"
     * WhatsApps during the grace window while their debit is mid-flight.
     */
    billing_mode: {
        type: String,
        required: false,
        default: 'one_time',
        enum: ['one_time', 'recurring']
    },
    is_trial: {
        // True for 7-day free-trial enrollments that haven't been purchased yet.
        type: Boolean,
        required: false,
        default: false
    },
    trial_reminders_sent: {
        // Which trial purchase reminders have already gone out: 'day4' | 'day6' | '3h'.
        type: [String],
        required: false,
        default: []
    },
    renewal_expired_reminders_sent: {
        // Which post-expiry renewal reminders have already gone out: '1d' | '3d' | '7d'.
        type: [String],
        required: false,
        default: []
    }
}, {
    timestamps: true, // This automatically adds createdAt and updatedAt fields
    collection: 'enrollments'
});

// Indexes for better query performance
enrollmentSchema.index({ student_id: 1 });
enrollmentSchema.index({ pricing_plan_id: 1 });
enrollmentSchema.index({ status: 1 });
enrollmentSchema.index({ payment_status: 1 });

// Create compound index for course enrollments (non-unique to allow multiple enrollments)
enrollmentSchema.index({ student_id: 1, course_id: 1 }); // Allow multiple enrollments per course

/**
 * One mandate funds exactly one enrollment.
 *
 * {student_id, course_id} is deliberately non-unique, so it cannot serialize
 * the three callers that create a recurring enrollment concurrently (the
 * webhook, the status poll and the reconciliation cron). An upsert on a
 * non-unique key does NOT collapse to one document — two racing callers both
 * insert — which left a paying customer with two enrollment rows.
 *
 * PARTIAL so it applies only to rows that actually carry a mandate id: every
 * legacy and one-time enrollment lacks the field and is untouched, so this
 * needs no migration and cannot collide with existing data.
 */
enrollmentSchema.index(
    { razorpay_subscription_id: 1 },
    {
        unique: true,
        partialFilterExpression: { razorpay_subscription_id: { $type: 'string' } },
        /**
         * Explicitly named, and NOT the default `razorpay_subscription_id_1`.
         *
         * Production already carries a plain non-unique index under that
         * default name (the field used to declare `index: true`). Reusing it
         * would make the server reject this one — "an existing index has the
         * same name as the requested index" — leaving the collection with no
         * unique constraint while the code assumed it had one. A distinct name
         * lets the new index build alongside the old one; the old one is now
         * redundant and can be dropped whenever convenient.
         */
        name: 'razorpay_subscription_id_unique'
    }
);

// Virtual for course details
enrollmentSchema.virtual('course_details', {
    ref: 'Course',
    localField: 'course_id',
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

// Pre-save middleware for enrollment validation
enrollmentSchema.pre('save', async function(next) {
    try {
        // Add any other validation logic here if needed
        // Multiple enrollments in the same course are now allowed
        next();
    } catch (error) {
        console.error('Error in enrollment pre-save middleware:', error);
        next(error as Error);
    }
});

// Static method to get enrollments by student
enrollmentSchema.statics.findByStudent = function(studentId: string) {
    return this.find({ student_id: studentId })
        .populate('course_id')
        .populate('pricing_plan_id')
        .populate('student_id');
};

// Static method to get enrollments by course
enrollmentSchema.statics.findByCourse = function(courseId: string) {
    return this.find({ course_id: courseId })
        .populate('student_id')
        .populate('pricing_plan_id');
};

// Static method to get active enrollments
enrollmentSchema.statics.findActive = function() {
    return this.find({ status: 'active' })
        .populate('student_id')
        .populate('course_id')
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

// Event trigger: when a student is enrolled in a course (any path — purchase, manual admin,
// AI, free, trial — all use Enrollment.create → save), add them to matching permanent classes.
// Fire-and-forget so a membership-sync error never blocks/aborts the enrollment.
enrollmentSchema.post('save', function (doc: any) {
    if (!doc) return;
    // Inactive/expired enrollment → drop them from matching course-mode permanent classes
    // in real time (expiry also runs through .save(), so this covers both). Active → add.
    if (doc.status === 'inactive') {
        removeStudentFromCourseClasses(doc.student_id, doc.course_id).catch(() => { /* logged inside */ });
    } else {
        addStudentToCourseClasses(doc.student_id, doc.course_id).catch(() => { /* logged inside */ });
    }
});

// Create and export the model
const Enrollment = mongoose.model<IEnrollment>('Enrollment', enrollmentSchema);

export default Enrollment;
