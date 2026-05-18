import { Types } from 'mongoose';
import type { ExpiryNotificationType } from '@/models/ExpiryNotification/subscriptionExpiryNotification.model';

export interface EligibleEnrollmentDTO {
    enrollmentId: Types.ObjectId;
    studentId: Types.ObjectId;
    courseId: Types.ObjectId;
    pricingPlanId?: Types.ObjectId;
    studentFirstName: string;
    studentLastName: string;
    studentPhone: string;
    courseTitle: string;
    expiryDate: Date;
}

export interface ProcessNotificationInput {
    eligible: EligibleEnrollmentDTO;
    notificationType: ExpiryNotificationType;
    correlationId: string;
}

export type ProcessNotificationOutcome =
    | { outcome: 'sent'; notificationId: string }
    | { outcome: 'skipped_duplicate' }
    | { outcome: 'skipped_invalid_phone' }
    | { outcome: 'failed'; errorMessage: string };

export interface BatchRunSummary {
    correlationId: string;
    notificationType: ExpiryNotificationType;
    totalEligible: number;
    sent: number;
    skippedDuplicate: number;
    skippedInvalidPhone: number;
    failed: number;
    startedAt: Date;
    finishedAt: Date;
}
