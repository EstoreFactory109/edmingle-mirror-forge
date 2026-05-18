import { Types } from 'mongoose';
import SubscriptionExpiryNotification, {
    ExpiryNotificationStatus,
    ExpiryNotificationType,
    ISubscriptionExpiryNotification
} from '@/models/ExpiryNotification/subscriptionExpiryNotification.model';
import Enrollment from '@/models/EnrollmentAndStudentManagement/enrollments.model';
import type { EligibleEnrollmentDTO } from '../dto/expiryNotification.dto';

export interface ReserveSlotInput {
    studentId: Types.ObjectId;
    courseId: Types.ObjectId;
    enrollmentId: Types.ObjectId;
    expiryDate: Date;
    notificationType: ExpiryNotificationType;
    notificationKey: string;
    whatsappNumber: string;
    paymentLink: string;
    correlationId: string;
}

export interface ReserveSlotResult {
    isNew: boolean;
    notification: ISubscriptionExpiryNotification;
}

export interface EligibleEnrollmentsQueryInput {
    rangeStart: Date;
    rangeEnd: Date;
    batchSize: number;
}

export class ExpiryNotificationRepository {
    /**
     * Atomic upsert. Returns isNew=true only when this caller inserted the row
     * (won the race) and the slot was previously empty. Concurrent runners or
     * already-sent rows return isNew=false and the caller must skip.
     */
    async reserveSlot(input: ReserveSlotInput): Promise<ReserveSlotResult> {
        const existing = await SubscriptionExpiryNotification.findOne({ notification_key: input.notificationKey });
        if (existing) return { isNew: false, notification: existing };

        try {
            const created = await SubscriptionExpiryNotification.create({
                student_id: input.studentId,
                course_id: input.courseId,
                enrollment_id: input.enrollmentId,
                expiry_date: input.expiryDate,
                notification_type: input.notificationType,
                notification_key: input.notificationKey,
                whatsapp_number: input.whatsappNumber,
                payment_link: input.paymentLink,
                sent_status: 'pending',
                retry_count: 0,
                correlation_id: input.correlationId
            });
            return { isNew: true, notification: created };
        } catch (err: any) {
            if (err?.code === 11000) {
                const fallback = await SubscriptionExpiryNotification.findOne({ notification_key: input.notificationKey });
                if (fallback) return { isNew: false, notification: fallback };
            }
            throw err;
        }
    }

    async markSent(
        notificationId: Types.ObjectId,
        providerName: string,
        providerResponse: unknown,
        attempts: number
    ): Promise<void> {
        await SubscriptionExpiryNotification.updateOne(
            { _id: notificationId },
            {
                $set: {
                    sent_status: 'sent' as ExpiryNotificationStatus,
                    sent_at: new Date(),
                    provider_name: providerName,
                    provider_response: providerResponse,
                    retry_count: attempts,
                    error_message: undefined
                }
            }
        );
    }

    async markFailed(
        notificationId: Types.ObjectId,
        providerName: string,
        providerResponse: unknown,
        attempts: number,
        errorMessage: string
    ): Promise<void> {
        await SubscriptionExpiryNotification.updateOne(
            { _id: notificationId },
            {
                $set: {
                    sent_status: 'failed' as ExpiryNotificationStatus,
                    provider_name: providerName,
                    provider_response: providerResponse,
                    retry_count: attempts,
                    error_message: errorMessage.slice(0, 1_000)
                }
            }
        );
    }

    async markSkipped(notificationId: Types.ObjectId, reason: string): Promise<void> {
        await SubscriptionExpiryNotification.updateOne(
            { _id: notificationId },
            { $set: { sent_status: 'skipped' as ExpiryNotificationStatus, error_message: reason } }
        );
    }

    /**
     * Streams eligible enrollments in batches via Mongoose cursor. Caller is
     * responsible for batch-level concurrency.
     */
    async *streamEligibleEnrollments(input: EligibleEnrollmentsQueryInput): AsyncGenerator<EligibleEnrollmentDTO[]> {
        const cursor = Enrollment.find({
            expire_date: { $gte: input.rangeStart, $lt: input.rangeEnd },
            status: 'active',
            payment_status: 'paid'
        })
            .populate('student_id', 'phone first_name last_name email')
            .populate('course_id', 'title')
            .lean()
            .cursor({ batchSize: input.batchSize });

        let buffer: EligibleEnrollmentDTO[] = [];
        for await (const raw of cursor as any) {
            const student = raw.student_id;
            const course = raw.course_id;
            if (!student || !course) continue;
            buffer.push({
                enrollmentId: raw._id,
                studentId: student._id,
                courseId: course._id,
                pricingPlanId: raw.pricing_plan_id ?? undefined,
                studentFirstName: student.first_name ?? '',
                studentLastName: student.last_name ?? '',
                studentPhone: student.phone ?? '',
                courseTitle: course.title ?? '',
                expiryDate: raw.expire_date
            });
            if (buffer.length >= input.batchSize) {
                yield buffer;
                buffer = [];
            }
        }
        if (buffer.length > 0) yield buffer;
    }
}
