import mongoose, { Schema, Document } from 'mongoose';
import { IPayment } from '../../Types/Models.Types';

// Payment Schema
const paymentSchema = new Schema<IPayment>({
    enrollment_id: {
        type: Schema.Types.ObjectId,
        ref: 'Enrollment',
        required: false // Made optional since we create enrollment after payment
    },
    temporary_enrollment_id: {
        type: String,
        required: false // Temporary ID used during checkout
    },
    student_id: {
        type: Schema.Types.ObjectId,
        ref: 'Profile',
        required: false
    },
    amount: {
        type: Number,
        required: true,
        min: 0
    },
    currency: {
        type: String,
        required: true,
        default: 'INR',
        uppercase: true
    },
    payment_method: {
        type: String,
        required: true,
        enum: ['razorpay', 'stripe', 'paypal', 'bank_transfer', 'cash', 'upi', 'card']
    },
    status: {
        type: String,
        required: true,
        enum: ['pending', 'completed', 'failed', 'refunded']
    },
    razorpay_payment_id: {
        type: String,
        required: false
    },
    razorpay_order_id: {
        type: String,
        required: false
    },
    // ---- recurring billing -------------------------------------------------
    // Set on upfront and recurring debits so a mandate's payments can be found
    // without a join. Indexed because reconciliation counts local rows per
    // subscription to detect a webhook it never received.
    razorpay_subscription_id: {
        type: String,
        required: false,
        index: true
    },
    razorpay_invoice_id: {
        type: String,
        required: false
    },
    /**
     * What kind of charge this was.
     *
     * Defaults to 'one_time', which makes every pre-existing row correct with no
     * migration, and is what lets admin reporting tell a discounted first period
     * from a full monthly renewal.
     */
    payment_kind: {
        type: String,
        required: false,
        default: 'one_time',
        index: true,
        enum: ['one_time', 'subscription_upfront', 'subscription_recurring', 'subscription_retry']
    }
}, {
    timestamps: true, // This automatically adds createdAt and updatedAt fields
    collection: 'payments'
});

// Indexes for better query performance
paymentSchema.index({ enrollment_id: 1 });
paymentSchema.index({ student_id: 1 });
paymentSchema.index({ status: 1 });
paymentSchema.index({ payment_method: 1 });
paymentSchema.index({ razorpay_payment_id: 1 });
paymentSchema.index({ razorpay_order_id: 1 });
paymentSchema.index({ createdAt: -1 });
paymentSchema.index({ student_id: 1, status: 1 });

// Virtual for enrollment details
paymentSchema.virtual('enrollment_details', {
    ref: 'Enrollment',
    localField: 'enrollment_id',
    foreignField: '_id',
    justOne: true
});

// Virtual for student details
paymentSchema.virtual('student_details', {
    ref: 'Profile',
    localField: 'student_id',
    foreignField: '_id',
    justOne: true
});

// Ensure virtual fields are serialized
paymentSchema.set('toJSON', { virtuals: true });
paymentSchema.set('toObject', { virtuals: true });

// Pre-save middleware to validate payment
paymentSchema.pre('save', function(next) {
    // Ensure amount is positive
    if (this.amount < 0) {
        const error = new Error('Payment amount cannot be negative');
        return next(error);
    }

    // Validate Razorpay fields if payment method is razorpay
    if (this.payment_method === 'razorpay' && this.status === 'completed') {
        if (!this.razorpay_payment_id) {
            const error = new Error('Razorpay payment ID is required for completed Razorpay payments');
            return next(error);
        }
    }

    next();
});

// Static method to get payments by enrollment
paymentSchema.statics.findByEnrollment = function(enrollmentId: string) {
    return this.find({ enrollment_id: enrollmentId })
        .populate('enrollment_id')
        .populate('student_id')
        .sort({ createdAt: -1 });
};

// Static method to get payments by student
paymentSchema.statics.findByStudent = function(studentId: string) {
    return this.find({ student_id: studentId })
        .populate('enrollment_id')
        .sort({ createdAt: -1 });
};

// Static method to get payments by status
paymentSchema.statics.findByStatus = function(status: string) {
    return this.find({ status: status })
        .populate('enrollment_id')
        .populate('student_id')
        .sort({ createdAt: -1 });
};

// Static method to get payments by date range
paymentSchema.statics.findByDateRange = function(startDate: Date, endDate: Date) {
    return this.find({
        createdAt: {
            $gte: startDate,
            $lte: endDate
        }
    })
    .populate('enrollment_id')
    .populate('student_id')
    .sort({ createdAt: -1 });
};

// Static method to get successful payments
paymentSchema.statics.findSuccessful = function() {
    return this.find({ status: 'completed' })
        .populate('enrollment_id')
        .populate('student_id')
        .sort({ createdAt: -1 });
};

// Static method to get failed payments
paymentSchema.statics.findFailed = function() {
    return this.find({ status: 'failed' })
        .populate('enrollment_id')
        .populate('student_id')
        .sort({ createdAt: -1 });
};

// Static method to get refunded payments
paymentSchema.statics.findRefunded = function() {
    return this.find({ status: 'refunded' })
        .populate('enrollment_id')
        .populate('student_id')
        .sort({ createdAt: -1 });
};

// Instance method to mark payment as completed
paymentSchema.methods.markCompleted = function(razorpayPaymentId?: string, razorpayOrderId?: string) {
    this.status = 'completed';
    if (razorpayPaymentId) this.razorpay_payment_id = razorpayPaymentId;
    if (razorpayOrderId) this.razorpay_order_id = razorpayOrderId;
    return this.save();
};

// Instance method to mark payment as failed
paymentSchema.methods.markFailed = function() {
    this.status = 'failed';
    return this.save();
};

// Instance method to mark payment as refunded
paymentSchema.methods.markRefunded = function() {
    this.status = 'refunded';
    return this.save();
};

// Instance method to get formatted amount
paymentSchema.methods.getFormattedAmount = function() {
    return `${this.currency} ${this.amount.toFixed(2)}`;
};

// Instance method to check if payment is successful
paymentSchema.methods.isSuccessful = function() {
    return this.status === 'completed';
};

// Instance method to check if payment is pending
paymentSchema.methods.isPending = function() {
    return this.status === 'pending';
};

// Instance method to check if payment failed
paymentSchema.methods.isFailed = function() {
    return this.status === 'failed';
};

// Instance method to check if payment is refunded
paymentSchema.methods.isRefunded = function() {
    return this.status === 'refunded';
};

// Create and export the model
const Payment = mongoose.model<IPayment>('Payment', paymentSchema);

export default Payment;
