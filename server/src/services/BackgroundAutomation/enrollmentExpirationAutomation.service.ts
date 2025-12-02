import 'dotenv/config';
import cron from 'node-cron';
import Enrollment from '@/models/EnrollmentAndStudentManagement/enrollments.model';
import Profile from '@/models/Profile/profile.model';
import Course from '@/models/Courses/course.model';
import SendExpirationReminderService from '@/services/Whatsapp/sendExpirationReminder.service';
import { checkAndUpdateExpiredEnrollments } from '@/utils/enrollmentExpiration';
import logger from '@/utils/logger';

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

        // Run daily at 1:26 PM
        cron.schedule('26 13 * * *', async () => {
            logger.info('Running scheduled enrollment expiration check...');
            await this.checkAndProcessExpiringEnrollments();
        });
        logger.info('Enrollment expiration automation enabled - runs daily at 1:26 PM');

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
            // Use UTC dates for MongoDB queries to avoid timezone issues
            const now = new Date();
            const todayUTC = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
            
            // Calculate dates for 3 days and 1 day before expiration (in UTC)
            const threeDaysLater = new Date(todayUTC);
            threeDaysLater.setUTCDate(threeDaysLater.getUTCDate() + 3);
            
            const oneDayLater = new Date(todayUTC);
            oneDayLater.setUTCDate(oneDayLater.getUTCDate() + 1);
            
            // Get base URL for payment links (from environment or default)
            const baseUrl = process.env.FRONTEND_URL || process.env.CLIENT_URL || 'http://localhost:8080';
            
            // Find enrollments expiring in 3 days (using UTC dates)
            const threeDaysStart = new Date(Date.UTC(threeDaysLater.getUTCFullYear(), threeDaysLater.getUTCMonth(), threeDaysLater.getUTCDate()));
            const threeDaysEnd = new Date(Date.UTC(threeDaysLater.getUTCFullYear(), threeDaysLater.getUTCMonth(), threeDaysLater.getUTCDate() + 1));
            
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

            // Find enrollments expiring in 1 day (using UTC dates)
            const oneDayStart = new Date(Date.UTC(oneDayLater.getUTCFullYear(), oneDayLater.getUTCMonth(), oneDayLater.getUTCDate()));
            const oneDayEnd = new Date(Date.UTC(oneDayLater.getUTCFullYear(), oneDayLater.getUTCMonth(), oneDayLater.getUTCDate() + 1));
            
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

            // Find enrollments that are expired (today or before) - use end of today in UTC
            // This ensures we catch all enrollments that expired on or before today
            const endOfTodayUTC = new Date(Date.UTC(todayUTC.getUTCFullYear(), todayUTC.getUTCMonth(), todayUTC.getUTCDate() + 1));
            
            const expiredEnrollments = await Enrollment.find({
                expire_date: {
                    $lt: endOfTodayUTC  // Less than start of tomorrow = today or before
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
                            
                            logger.info(`Processing 3-day reminder for enrollment ${enrollment._id}, original phone: ${phoneNumber}, formatted phone: ${formattedPhone}`);
                            
                            // Build payment link with enrollment and course details
                            const paymentLink = this.buildRenewalPaymentLink(
                                baseUrl,
                                enrollment._id.toString(),
                                course?._id?.toString() || '',
                                enrollment.pricing_plan_id?._id?.toString() || '',
                                student._id?.toString() || ''
                            );

                            logger.info(`Payment link generated: ${paymentLink}`);
                            await SendExpirationReminderService.sendBulkReminders([formattedPhone], paymentLink);
                            logger.info(`Sent 3-day expiration reminder to ${formattedPhone} for enrollment ${enrollment._id}`);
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
                            const paymentLink = this.buildRenewalPaymentLink(
                                baseUrl,
                                enrollment._id.toString(),
                                course?._id?.toString() || '',
                                enrollment.pricing_plan_id?._id?.toString() || '',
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
            schedule: "26 13 * * *", // Every day at 1:26 PM
            timeWindow: "1:26 PM daily"
        };
    }
}

export { EnrollmentExpirationAutomationService };
export default EnrollmentExpirationAutomationService.getInstance();

