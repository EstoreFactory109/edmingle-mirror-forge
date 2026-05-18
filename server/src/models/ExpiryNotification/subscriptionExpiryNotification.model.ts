import mongoose, { Schema, Document, Types } from 'mongoose';

export type ExpiryNotificationType = 'subscription_expiry_3d' | 'subscription_expiry_1d';
export type ExpiryNotificationStatus = 'pending' | 'sent' | 'failed' | 'skipped';

export interface ISubscriptionExpiryNotification extends Document {
    _id: Types.ObjectId;
    student_id: Types.ObjectId;
    course_id: Types.ObjectId;
    enrollment_id?: Types.ObjectId;
    expiry_date: Date;
    notification_type: ExpiryNotificationType;
    notification_key: string;
    whatsapp_number: string;
    payment_link: string;
    sent_status: ExpiryNotificationStatus;
    sent_at?: Date;
    provider_name?: string;
    provider_response?: unknown;
    retry_count: number;
    error_message?: string;
    correlation_id: string;
    createdAt: Date;
    updatedAt: Date;
}

const subscriptionExpiryNotificationSchema = new Schema<ISubscriptionExpiryNotification>({
    student_id: { type: Schema.Types.ObjectId, ref: 'Profile', required: true },
    course_id: { type: Schema.Types.ObjectId, ref: 'Course', required: true },
    enrollment_id: { type: Schema.Types.ObjectId, ref: 'Enrollment', required: false },
    expiry_date: { type: Date, required: true },
    notification_type: {
        type: String,
        required: true,
        enum: ['subscription_expiry_3d', 'subscription_expiry_1d']
    },
    notification_key: { type: String, required: true },
    whatsapp_number: { type: String, required: true },
    payment_link: { type: String, required: true },
    sent_status: {
        type: String,
        required: true,
        enum: ['pending', 'sent', 'failed', 'skipped'],
        default: 'pending'
    },
    sent_at: { type: Date, required: false },
    provider_name: { type: String, required: false },
    provider_response: { type: Schema.Types.Mixed, required: false },
    retry_count: { type: Number, required: true, default: 0 },
    error_message: { type: String, required: false },
    correlation_id: { type: String, required: true }
}, {
    timestamps: true,
    collection: 'subscription_expiry_notifications'
});

subscriptionExpiryNotificationSchema.index({ notification_key: 1 }, { unique: true });
subscriptionExpiryNotificationSchema.index({ sent_status: 1, createdAt: -1 });
subscriptionExpiryNotificationSchema.index({ student_id: 1, course_id: 1 });
subscriptionExpiryNotificationSchema.index({ correlation_id: 1 });

const SubscriptionExpiryNotification = mongoose.model<ISubscriptionExpiryNotification>(
    'SubscriptionExpiryNotification',
    subscriptionExpiryNotificationSchema
);

export default SubscriptionExpiryNotification;
