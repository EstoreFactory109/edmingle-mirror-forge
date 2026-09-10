import mongoose, { Schema, Document } from 'mongoose';
import { IPaymentTransaction } from '../../Types/Models.Types';

// Payment Transaction Schema
const paymentTransactionSchema = new Schema<IPaymentTransaction>({
    user_id: {
        type: String,
        required: true,
        trim: true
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
    status: {
        type: String,
        required: true,
        enum: ['pending', 'completed', 'failed', 'refunded', 'cancelled']
    },
    payment_method: {
        type: String,
        required: true,
        enum: ['razorpay', 'stripe', 'paypal', 'bank_transfer', 'cash', 'upi', 'card', 'wallet']
    },
    transaction_id: {
        type: String,
        required: false,
        unique: true,
        sparse: true // Allows multiple null values
    },
    razorpay_order_id: {
        type: String,
        required: false // Links this transaction to its Razorpay order for reliable lookup
    },
    // Mirrors the fields added to Payment, so the two ledgers stay comparable.
    razorpay_subscription_id: {
        type: String,
        required: false,
        index: true
    },
    payment_kind: {
        type: String,
        required: false,
        default: 'one_time',
        enum: ['one_time', 'subscription_upfront', 'subscription_recurring', 'subscription_retry']
    },
    payment_date: {
        type: Date,
        required: true,
        default: Date.now
    }
}, {
    timestamps: true, // This automatically adds createdAt and updatedAt fields
    collection: 'payment_transactions'
});

// Indexes for better query performance
paymentTransactionSchema.index({ user_id: 1 });
paymentTransactionSchema.index({ status: 1 });
paymentTransactionSchema.index({ payment_method: 1 });
paymentTransactionSchema.index({ razorpay_order_id: 1 });
paymentTransactionSchema.index({ payment_date: -1 });
paymentTransactionSchema.index({ user_id: 1, status: 1 });
paymentTransactionSchema.index({ user_id: 1, payment_date: -1 });
paymentTransactionSchema.index({ createdAt: -1 });

// Ensure virtual fields are serialized
paymentTransactionSchema.set('toJSON', { virtuals: true });
paymentTransactionSchema.set('toObject', { virtuals: true });

// Pre-save middleware to validate payment transaction
paymentTransactionSchema.pre('save', function(next) {
    // Ensure amount is positive
    if (this.amount < 0) {
        const error = new Error('Transaction amount cannot be negative');
        return next(error);
    }

    // Validate payment date is not in the future
    if (this.payment_date > new Date()) {
        const error = new Error('Payment date cannot be in the future');
        return next(error);
    }

    next();
});

// Static method to get transactions by user
paymentTransactionSchema.statics.findByUser = function(userId: string) {
    return this.find({ user_id: userId })
        .sort({ payment_date: -1 });
};

// Static method to get transactions by status
paymentTransactionSchema.statics.findByStatus = function(status: string) {
    return this.find({ status: status })
        .sort({ payment_date: -1 });
};

// Static method to get transactions by payment method
paymentTransactionSchema.statics.findByPaymentMethod = function(paymentMethod: string) {
    return this.find({ payment_method: paymentMethod })
        .sort({ payment_date: -1 });
};

// Static method to get transactions by date range
paymentTransactionSchema.statics.findByDateRange = function(startDate: Date, endDate: Date) {
    return this.find({
        payment_date: {
            $gte: startDate,
            $lte: endDate
        }
    }).sort({ payment_date: -1 });
};

// Static method to get successful transactions
paymentTransactionSchema.statics.findSuccessful = function() {
    return this.find({ status: 'completed' })
        .sort({ payment_date: -1 });
};

// Static method to get failed transactions
paymentTransactionSchema.statics.findFailed = function() {
    return this.find({ status: 'failed' })
        .sort({ payment_date: -1 });
};

// Static method to get pending transactions
paymentTransactionSchema.statics.findPending = function() {
    return this.find({ status: 'pending' })
        .sort({ payment_date: -1 });
};

// Static method to get refunded transactions
paymentTransactionSchema.statics.findRefunded = function() {
    return this.find({ status: 'refunded' })
        .sort({ payment_date: -1 });
};

// Static method to get transaction by transaction ID
paymentTransactionSchema.statics.findByTransactionId = function(transactionId: string) {
    return this.findOne({ transaction_id: transactionId });
};

// Static method to get user transaction summary
paymentTransactionSchema.statics.getUserTransactionSummary = function(userId: string) {
    return this.aggregate([
        { $match: { user_id: userId } },
        {
            $group: {
                _id: '$status',
                count: { $sum: 1 },
                totalAmount: { $sum: '$amount' }
            }
        }
    ]);
};

// Static method to get total revenue by date range
paymentTransactionSchema.statics.getRevenueByDateRange = function(startDate: Date, endDate: Date) {
    return this.aggregate([
        {
            $match: {
                status: 'completed',
                payment_date: {
                    $gte: startDate,
                    $lte: endDate
                }
            }
        },
        {
            $group: {
                _id: null,
                totalRevenue: { $sum: '$amount' },
                transactionCount: { $sum: 1 }
            }
        }
    ]);
};

// Instance method to mark transaction as completed
paymentTransactionSchema.methods.markCompleted = function(transactionId?: string) {
    this.status = 'completed';
    if (transactionId) this.transaction_id = transactionId;
    return this.save();
};

// Instance method to mark transaction as failed
paymentTransactionSchema.methods.markFailed = function() {
    this.status = 'failed';
    return this.save();
};

// Instance method to mark transaction as refunded
paymentTransactionSchema.methods.markRefunded = function() {
    this.status = 'refunded';
    return this.save();
};

// Instance method to mark transaction as cancelled
paymentTransactionSchema.methods.markCancelled = function() {
    this.status = 'cancelled';
    return this.save();
};

// Instance method to get formatted amount
paymentTransactionSchema.methods.getFormattedAmount = function() {
    return `${this.currency} ${this.amount.toFixed(2)}`;
};

// Instance method to check if transaction is successful
paymentTransactionSchema.methods.isSuccessful = function() {
    return this.status === 'completed';
};

// Instance method to check if transaction is pending
paymentTransactionSchema.methods.isPending = function() {
    return this.status === 'pending';
};

// Instance method to check if transaction failed
paymentTransactionSchema.methods.isFailed = function() {
    return this.status === 'failed';
};

// Instance method to check if transaction is refunded
paymentTransactionSchema.methods.isRefunded = function() {
    return this.status === 'refunded';
};

// Instance method to check if transaction is cancelled
paymentTransactionSchema.methods.isCancelled = function() {
    return this.status === 'cancelled';
};

// Create and export the model
const PaymentTransaction = mongoose.model<IPaymentTransaction>('PaymentTransaction', paymentTransactionSchema);

export default PaymentTransaction;
