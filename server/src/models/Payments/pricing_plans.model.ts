import mongoose, { Schema, Document } from 'mongoose';
import { IPricingPlan } from '../../Types/Models.Types';

// Pricing Plan Schema
const pricingPlanSchema = new Schema<IPricingPlan>({
    course_id: {
        type: Schema.Types.ObjectId,
        ref: 'Course',
        required: true
    },
    name: {
        type: String,
        required: true,
        trim: true
    },
    price: {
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
    is_active: {
        type: Boolean,
        default: true
    },
    expiry_duration: {
        type: String,
        required: false
    },
    expiry_unit: {
        type: String,
        required: false,
        enum: ['days', 'weeks', 'months', 'years']
    },
    type: {
        type: String,
        required: false,
        enum: ['one-time', 'subscription', 'installment']
    }
}, {
    timestamps: true, // This automatically adds createdAt and updatedAt fields
    collection: 'pricing_plans'
});

// Indexes for better query performance
pricingPlanSchema.index({ course_id: 1 });
pricingPlanSchema.index({ is_active: 1 });
pricingPlanSchema.index({ course_id: 1, is_active: 1 });
pricingPlanSchema.index({ price: 1 });
pricingPlanSchema.index({ type: 1 });

// Virtual for course details
pricingPlanSchema.virtual('course_details', {
    ref: 'Course',
    localField: 'course_id',
    foreignField: '_id',
    justOne: true
});

// Ensure virtual fields are serialized
pricingPlanSchema.set('toJSON', { virtuals: true });
pricingPlanSchema.set('toObject', { virtuals: true });

// Pre-save middleware to validate pricing plan
pricingPlanSchema.pre('save', function(next) {
    // Ensure price is positive
    if (this.price < 0) {
        const error = new Error('Price cannot be negative');
        return next(error);
    }

    // Validate expiry fields if provided
    if (this.expiry_duration && !this.expiry_unit) {
        const error = new Error('Expiry unit is required when expiry duration is provided');
        return next(error);
    }

    if (this.expiry_unit && !this.expiry_duration) {
        const error = new Error('Expiry duration is required when expiry unit is provided');
        return next(error);
    }

    next();
});

// Static method to get active pricing plans for a course
pricingPlanSchema.statics.findActiveByCourse = function(courseId: string) {
    return this.find({ 
        course_id: courseId, 
        is_active: true 
    }).sort({ price: 1 });
};

// Static method to get all pricing plans for a course
pricingPlanSchema.statics.findByCourse = function(courseId: string) {
    return this.find({ course_id: courseId })
        .populate('course_id')
        .sort({ price: 1 });
};

// Static method to get pricing plans by type
pricingPlanSchema.statics.findByType = function(type: string) {
    return this.find({ 
        type: type, 
        is_active: true 
    }).populate('course_id');
};

// Static method to get pricing plans within price range
pricingPlanSchema.statics.findByPriceRange = function(minPrice: number, maxPrice: number) {
    return this.find({ 
        price: { $gte: minPrice, $lte: maxPrice },
        is_active: true 
    }).populate('course_id');
};

// Instance method to activate pricing plan
pricingPlanSchema.methods.activate = function() {
    this.is_active = true;
    return this.save();
};

// Instance method to deactivate pricing plan
pricingPlanSchema.methods.deactivate = function() {
    this.is_active = false;
    return this.save();
};

// Instance method to update price
pricingPlanSchema.methods.updatePrice = function(newPrice: number) {
    if (newPrice < 0) {
        throw new Error('Price cannot be negative');
    }
    this.price = newPrice;
    return this.save();
};

// Instance method to get formatted price
pricingPlanSchema.methods.getFormattedPrice = function() {
    return `${this.currency} ${this.price.toFixed(2)}`;
};

// Create and export the model
const PricingPlan = mongoose.model<IPricingPlan>('PricingPlan', pricingPlanSchema);

export default PricingPlan;
