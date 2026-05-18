import 'dotenv/config';
import cron from 'node-cron';
import Enrollment from '@/models/EnrollmentAndStudentManagement/enrollments.model';
import Profile from '@/models/Profile/profile.model';
import Course from '@/models/Courses/course.model';
import SendExpirationReminderService from '@/services/Whatsapp/sendExpirationReminder.service';
import { checkAndUpdateExpiredEnrollments } from '@/utils/enrollmentExpiration';
import logger from '@/utils/logger';
import SubscriptionExpiryNotification from '@/models/ExpiryNotification/subscriptionExpiryNotification.model';
import { expiryDateToKey } from '@/modules/expiryNotification/utils/dateRange';
import { EXPIRY_NOTIFICATION_CONSTANTS } from '@/modules/expiryNotification/constants/expiryNotification.constants';

const LEGACY_CRON_PROVIDER = 'legacy_2am_cron';

class EnrollmentExpirationAutomationService {
    private static instance: EnrollmentExpirationAutomationService;
    private isRunning = false;

    private constructor() {}

    public static getInstance(): EnrollmentExpirationAutomationService {
        if (!EnrollmentExpirationAutomationService.instance) {
            EnrollmentExpirationAutomationService.instance = new EnrollmentExpirationAutomationService();
        }
        return EnrollmentExpirationAutomationService.instance;
    }

    /**
     * Start the automation service with cron job
     */
    public startAutomation(): void {
        if (this.isRunning) {
            logger.warn('Enrollment expiration automation service is already running');
            return;
        }

        logger.info('Starting enrollment expiration automation service...');

        // Run daily at 2:00 AM
        cron.schedule('0 2 * * *', async () => {
            logger.info('Running scheduled enrollment expiration check...');
            await this.checkAndProcessExpiringEnrollments();
        });
        logger.info('Enrollment expiration automation enabled - runs daily at 2:00 AM');

        this.isRunning = true;
        logger.info('Enrollment expiration automation service started successfully');
    }

    /**
     * Stop the automation service
     */
    public stopAutomation(): void {
        if (this.isRunning) {
            this.isRunning = false;
            logger.info('Enrollment expiration automation service stopped');
        }
    }

    /**
     * Check and process expiring enrollments
     */
    private async checkAndProcessExpiringEnrollments() {
        try {
            // Use local time (IST) for date comparisons since server runs in IST
            // and business logic is based on IST dates
            const now = new Date();
            
            // Get today's date at midnight in local timezone (IST)
            const todayLocal = new Date(now.getFullYear(), now.getMonth(), now.getDate());
            
            // Calculate dates for 3 days and 1 day before expiration
            const threeDaysLater = new Date(todayLocal);
            threeDaysLater.setDate(threeDaysLater.getDate() + 3);
            
            const oneDayLater = new Date(todayLocal);
            oneDayLater.setDate(oneDayLater.getDate() + 1);
            
            // Get base URL for payment links (from environment or default)
            const baseUrl = process.env.FRONTEND_URL || process.env.CLIENT_URL || 'http://localhost:8080';
            
            // Find enrollments expiring in 3 days (using local dates)
            const threeDaysStart = new Date(threeDaysLater.getFullYear(), threeDaysLater.getMonth(), threeDaysLater.getDate());
            const threeDaysEnd = new Date(threeDaysLater.getFullYear(), threeDaysLater.getMonth(), threeDaysLater.getDate() + 1);
            
            const enrollmentsExpiringIn3Days = await Enrollment.find({
                expire_date: {
                    $gte: threeDaysStart,
                    $lt: threeDaysEnd
                },
                status: { $ne: 'inactive' }, // Only active enrollments
                payment_status: { $ne: 'unpaid' } // Only paid enrollments
            })
            .populate('student_id', 'phone first_name last_name email')
            .populate('course_id', 'title price')
            .populate('pricing_plan_id', 'name price expiry_duration expiry_unit');

            logger.info(`Found ${enrollmentsExpiringIn3Days.length} enrollments expiring in 3 days`);

            // Find enrollments expiring in 1 day (using local dates)
            const oneDayStart = new Date(oneDayLater.getFullYear(), oneDayLater.getMonth(), oneDayLater.getDate());
            const oneDayEnd = new Date(oneDayLater.getFullYear(), oneDayLater.getMonth(), oneDayLater.getDate() + 1);
            
            const enrollmentsExpiringIn1Day = await Enrollment.find({
                expire_date: {
                    $gte: oneDayStart,
                    $lt: oneDayEnd
                },
                status: { $ne: 'inactive' },
                payment_status: { $ne: 'unpaid' }
            })
            .populate('student_id', 'phone first_name last_name email')
            .populate('course_id', 'title price')
            .populate('pricing_plan_id', 'name price expiry_duration expiry_unit');

            logger.info(`Found ${enrollmentsExpiringIn1Day.length} enrollments expiring in 1 day`);

            // Find enrollments that are expired (expire_date is BEFORE today)
            // If expire_date = Dec 3rd, user can access till end of Dec 3rd, expires on Dec 4th
            
            // Debug: Log the date being used for comparison
            logger.info(`DEBUG: Today local for comparison: ${todayLocal.toISOString()} (${todayLocal.toString()})`);
            logger.info(`DEBUG: Current time: ${now.toString()}`);
            
            // First, let's find ALL enrollments with expire_date to see what's in the database
            const allEnrollmentsWithExpireDate = await Enrollment.find({
                expire_date: { $exists: true, $ne: null },
                status: { $ne: 'inactive' }
            }).select('expire_date status payment_status student_id').limit(10);
            
            logger.info(`DEBUG: Sample active enrollments with expire_date:`);
            allEnrollmentsWithExpireDate.forEach((e: any) => {
                const expDate = new Date(e.expire_date);
                logger.info(`  - ID: ${e._id}, expire_date: ${expDate.toISOString()}, status: ${e.status}, payment_status: ${e.payment_status}`);
                logger.info(`    Is expired? ${expDate < todayLocal} (expire_date ${expDate.toISOString()} < todayLocal ${todayLocal.toISOString()})`);
            });
            
            const expiredEnrollments = await Enrollment.find({
                expire_date: {
                    $lt: todayLocal  // Strictly less than today = expired (yesterday or earlier)
                },
                status: { $ne: 'inactive' } // Only update if not already inactive
            });

            logger.info(`Found ${expiredEnrollments.length} expired enrollments to update`);

            // Send reminders for 3 days before expiration
            for (const enrollment of enrollmentsExpiringIn3Days) {
                try {
                    const student = enrollment.student_id as any;
                    const course = enrollment.course_id as any;
                    
                    if (student) {
                        // Get phone number - check both 'phone' and 'contact_number' fields
                        const phoneNumber = (student as any).phone || (student as any).contact_number;
                        
                        if (phoneNumber) {
                            // Format phone number: remove spaces, dashes, and ensure it starts with country code
                            let formattedPhone = phoneNumber.toString().replace(/[\s\-\(\)]/g, '');

                            // If phone doesn't start with country code, assume India (+91)
                            if (!formattedPhone.startsWith('91') && formattedPhone.length === 10) {
                                formattedPhone = '91' + formattedPhone;
                            }

                            // Cross-module dedup guard: the 3-day reminder is owned by the
                            // modules/expiryNotification cron (19:30 Asia/Kolkata). This 2 AM
                            // cron runs earlier in the day, so we (a) skip if that cron
                            // already wrote a 'sent' row, and (b) write our own row after
                            // sending so the 19:30 cron treats it as already-handled.
                            // Use Asia/Kolkata tz to compute the date key so both crons agree.
                            const expiryKey = expiryDateToKey(
                                enrollment.expire_date as Date,
                                EXPIRY_NOTIFICATION_CONSTANTS.DEFAULT_TIMEZONE
                            );
                            const notificationKey = `${String(student._id)}:${String(course?._id ?? '')}:${expiryKey}:${EXPIRY_NOTIFICATION_CONSTANTS.NOTIFICATION_TYPE_3D}`;

                            const existingSent = await SubscriptionExpiryNotification.findOne({
                                notification_key: notificationKey,
                                sent_status: 'sent'
                            }).lean();
                            if (existingSent) {
                                logger.info(`Skipping 3-day reminder for enrollment ${enrollment._id} — already sent (notification_id: ${existingSent._id})`);
                                continue;
                            }

                            logger.info(`Processing 3-day reminder for enrollment ${enrollment._id}, original phone: ${phoneNumber}, formatted phone: ${formattedPhone}`);

                            // Build payment link with enrollment and course details
                            const pricingPlan = enrollment.pricing_plan_id as any;
                            const paymentLink = this.buildRenewalPaymentLink(
                                baseUrl,
                                enrollment._id.toString(),
                                course?._id?.toString() || '',
                                pricingPlan?._id?.toString() || '',
                                student._id?.toString() || ''
                            );

                            logger.info(`Payment link generated: ${paymentLink}`);
                            const sendResult = await SendExpirationReminderService.sendBulkReminders([formattedPhone], paymentLink);
                            logger.info(`Sent 3-day expiration reminder to ${formattedPhone} for enrollment ${enrollment._id}`);

                            // Best-effort write to the shared log so the 18:15 cron skips this row.
                            try {
                                await SubscriptionExpiryNotification.updateOne(
                                    { notification_key: notificationKey },
                                    {
                                        $setOnInsert: {
                                            student_id: student._id,
                                            course_id: course?._id,
                                            enrollment_id: enrollment._id,
                                            expiry_date: enrollment.expire_date,
                                            notification_type: EXPIRY_NOTIFICATION_CONSTANTS.NOTIFICATION_TYPE_3D,
                                            notification_key: notificationKey,
                                            whatsapp_number: formattedPhone,
                                            payment_link: paymentLink,
                                            sent_status: sendResult?.success ? 'sent' : 'failed',
                                            sent_at: sendResult?.success ? new Date() : undefined,
                                            provider_name: LEGACY_CRON_PROVIDER,
                                            retry_count: 1,
                                            correlation_id: `${LEGACY_CRON_PROVIDER}_${enrollment._id}_${Date.now()}`
                                        }
                                    },
                                    { upsert: true }
                                );
                            } catch (logErr: any) {
                                logger.warn(`Could not record legacy 3-day reminder log for ${enrollment._id}: ${logErr?.message ?? logErr}`);
                            }
                        } else {
                            logger.warn(`No phone number found for student in enrollment ${enrollment._id}. Student data: ${JSON.stringify(student)}`);
                        }
                    } else {
                        logger.warn(`No student data found for enrollment ${enrollment._id}`);
                    }
                } catch (error: any) {
                    logger.error(`Error sending 3-day reminder for enrollment ${enrollment._id}: ${error.message}`);
                }
            }

            // Send reminders for 1 day before expiration
            for (const enrollment of enrollmentsExpiringIn1Day) {
                try {
                    const student = enrollment.student_id as any;
                    const course = enrollment.course_id as any;
                    
                    if (student) {
                        // Get phone number - check both 'phone' and 'contact_number' fields
                        const phoneNumber = (student as any).phone || (student as any).contact_number;
                        
                        if (phoneNumber) {
                            // Format phone number: remove spaces, dashes, and ensure it starts with country code
                            let formattedPhone = phoneNumber.toString().replace(/[\s\-\(\)]/g, '');
                            
                            // If phone doesn't start with country code, assume India (+91)
                            if (!formattedPhone.startsWith('91') && formattedPhone.length === 10) {
                                formattedPhone = '91' + formattedPhone;
                            }
                            
                            logger.info(`Processing 1-day reminder for enrollment ${enrollment._id}, original phone: ${phoneNumber}, formatted phone: ${formattedPhone}`);
                            
                            // Build payment link
                            const pricingPlan = enrollment.pricing_plan_id as any;
                            const paymentLink = this.buildRenewalPaymentLink(
                                baseUrl,
                                enrollment._id.toString(),
                                course?._id?.toString() || '',
                                pricingPlan?._id?.toString() || '',
                                student._id?.toString() || ''
                            );

                            logger.info(`Payment link generated: ${paymentLink}`);
                            await SendExpirationReminderService.sendBulkReminders([formattedPhone], paymentLink);
                            logger.info(`Sent 1-day expiration reminder to ${formattedPhone} for enrollment ${enrollment._id}`);
                        } else {
                            logger.warn(`No phone number found for student in enrollment ${enrollment._id}. Student data: ${JSON.stringify(student)}`);
                        }
                    } else {
                        logger.warn(`No student data found for enrollment ${enrollment._id}`);
                    }
                } catch (error: any) {
                    logger.error(`Error sending 1-day reminder for enrollment ${enrollment._id}: ${error.message}`);
                }
            }

            // Update expired enrollments
            await checkAndUpdateExpiredEnrollments(expiredEnrollments);
            logger.info(`Updated ${expiredEnrollments.length} expired enrollments`);

            logger.info('Enrollment expiration check completed successfully');
        } catch (error: any) {
            logger.error(`Error in enrollment expiration check: ${error.message}`);
        }
    }

    /**
     * Build renewal payment link with all necessary parameters
     */
    private buildRenewalPaymentLink(
        baseUrl: string,
        enrollmentId: string,
        courseId: string,
        pricingPlanId: string,
        studentId: string
    ): string {
        const params = new URLSearchParams({
            enrollmentId,
            courseId,
            studentId,
            renew: 'true'
        });
        
        // Only add pricingPlanId if it exists and is not empty
        if (pricingPlanId && pricingPlanId.trim() !== '') {
            params.append('pricingPlanId', pricingPlanId);
        }
        
        return `${baseUrl}/renew?${params.toString()}`;
    }

    /**
     * Manual trigger for testing
     */
    public async manualTrigger(): Promise<void> {
        logger.info('Manually triggering enrollment expiration check...');
        await this.checkAndProcessExpiringEnrollments();
    }

    /**
     * Get the current status of the automation service
     */
    public getStatus(): { 
        isRunning: boolean; 
        schedule: string;
        timeWindow: string;
    } {
        return {
            isRunning: this.isRunning,
            schedule: "0 2 * * *", // Every day at 2:00 AM
            timeWindow: "2:00 AM daily"
        };
    }
}

export { EnrollmentExpirationAutomationService };
export default EnrollmentExpirationAutomationService.getInstance();

