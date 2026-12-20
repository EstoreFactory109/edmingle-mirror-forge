import 'dotenv/config';
import cron from 'node-cron';
import SubBatch from '@/models/Courses/subBatch.model';
import SendReminderService from '@/services/Whatsapp/sendReminder.service';
import logger from '@/utils/logger';
import { isAutomationEnabled } from '@/services/AutomationControl/automationControl.service';
import { formatClassTime, istClassStart, withClassLinkContext, type ClassLinkRecipient } from '@/services/Msg91/sendContext';



export class SubBatchReminderAutomationService {
    private static instance: SubBatchReminderAutomationService;
    private isRunning = false;
    private cronTask: ReturnType<typeof cron.schedule> | null = null;

    private constructor() {}

    public static getInstance(): SubBatchReminderAutomationService {
        if (!SubBatchReminderAutomationService.instance) {
            SubBatchReminderAutomationService.instance = new SubBatchReminderAutomationService();
        }
        return SubBatchReminderAutomationService.instance;
    }

    /**
     * Start the automation service with cron job
     */
    public startAutomation(): void {
        if (this.isRunning) {
            logger.warn('SubBatch reminder automation service is already running');
            return;
        }

        logger.info('Starting SubBatch reminder automation service...');

        // Run every 15 minutes to check for upcoming subBatch classes
        this.cronTask = cron.schedule('*/15 * * * *', async () => {
            logger.info('Running scheduled subBatch reminder check...');
            await this.checkAndSendSubBatchReminders();
        });
        logger.info('SubBatch reminder automation enabled - runs every 15 minutes');

        // Run daily at midnight to delete expired subBatches
        cron.schedule('0 0 * * *', async () => {
            logger.info('Running daily expired subBatch cleanup...');
            await this.deleteExpiredSubBatches();
        }, { timezone: 'Asia/Kolkata' });
        logger.info('SubBatch expiration cleanup enabled - runs daily at midnight IST');

        this.isRunning = true;
        logger.info('SubBatch reminder automation service started successfully');
    }

    /**
     * Stop the automation service
     */
    public stopAutomation(): void {
        if (!this.isRunning) {
            logger.warn('SubBatch reminder automation service is not running');
            return;
        }

        // Stop the cron task if it exists
        if (this.cronTask) {
            this.cronTask.stop();
            this.cronTask = null;
        }
        
        this.isRunning = false;
        logger.info('SubBatch reminder automation service stopped');
    }

    /**
     * Check for subBatches with schedules in the next 15 minutes and send reminders
     */
    private async checkAndSendSubBatchReminders(): Promise<void> {
        try {
            if (!(await isAutomationEnabled('sub_batch_reminders'))) {
                logger.info('Sub-batch reminders automation is disabled — skipping this run.');
                return;
            }
            const now = new Date();
            const currentDayOfWeek = now.getDay(); // 0 = Sunday, 6 = Saturday
            const currentTime = now.toTimeString().slice(0, 5); // HH:MM format
            const currentMinutes = this.timeToMinutes(currentTime);

            // Calculate 15 minutes from now
            const fifteenMinutesFromNow = new Date(now.getTime() + 15 * 60 * 1000);
            const fifteenMinutesFromNowTime = fifteenMinutesFromNow.toTimeString().slice(0, 5);
            const fifteenMinutesFromNowMinutes = this.timeToMinutes(fifteenMinutesFromNowTime);

            logger.info(`Checking for subBatches with schedules in next 15 minutes (current time: ${currentTime}, checking until: ${fifteenMinutesFromNowTime})`);

            // Get all active subBatches (where current date is between startDate and endDate)
            const activeSubBatches = await SubBatch.find({
                startDate: { $lte: now },
                endDate: { $gte: now }
            })
            .populate({
                path: 'batchId',
                select: 'title zoom_join_url course_id',
                populate: {
                    path: 'course_id',
                    select: 'title'
                }
            })
            .populate('studentId', 'first_name last_name phone')
            .populate({
                path: 'schedule',
                select: 'day_of_week start_time end_time'
            });

            logger.info(`Found ${activeSubBatches.length} active subBatches`);

            if (activeSubBatches.length === 0) {
                logger.info('No active subBatches found');
                return;
            }

            // Check each subBatch for schedules in the next 15 minutes
            for (const subBatch of activeSubBatches) {
                try {
                    const batch = subBatch.batchId as any;
                    const schedules = Array.isArray(subBatch.schedule) ? subBatch.schedule : [];
                    const students = Array.isArray(subBatch.studentId) ? subBatch.studentId : [];

                    if (!batch || !batch.zoom_join_url) {
                        logger.info(`SubBatch ${subBatch._id} - Batch has no zoom_join_url, skipping`);
                        continue;
                    }

                    if (students.length === 0) {
                        logger.info(`SubBatch ${subBatch._id} - No students enrolled, skipping`);
                        continue;
                    }

                    // Check if any schedule is in the next 15 minutes
                    let hasUpcomingSchedule = false;
                    let classStartTime = '';

                    for (const schedule of schedules) {
                        const scheduleData = typeof schedule === 'object' && schedule !== null && 'day_of_week' in schedule
                            ? schedule as any
                            : null;

                        if (!scheduleData || scheduleData.day_of_week === undefined) {
                            continue;
                        }

                        const scheduleDay = scheduleData.day_of_week;
                        const scheduleStartTime = scheduleData.start_time;

                        // Check if schedule is today
                        if (scheduleDay === currentDayOfWeek) {
                            const scheduleMinutes = this.timeToMinutes(scheduleStartTime);

                            // Check if schedule is in the next 15 minutes
                            if (scheduleMinutes >= currentMinutes && scheduleMinutes <= fifteenMinutesFromNowMinutes) {
                                hasUpcomingSchedule = true;
                                classStartTime = scheduleStartTime;
                                logger.info(`SubBatch ${subBatch._id} - Found schedule at ${scheduleStartTime} in next 15 minutes`);
                                break;
                            }
                        }
                    }

                    if (hasUpcomingSchedule) {
                        // Send reminders to all students in this subBatch
                        await this.sendRemindersToSubBatchStudents(subBatch, batch.zoom_join_url, classStartTime);
                    }
                } catch (error: any) {
                    logger.error(`Error processing subBatch ${subBatch._id}: ${error.message}`);
                    // Continue with next subBatch
                }
            }
        } catch (error: any) {
            logger.error(`Error in checkAndSendSubBatchReminders: ${error.message}`);
        }
    }

    /**
     * Send WhatsApp reminders to all students in a subBatch
     */
    private async sendRemindersToSubBatchStudents(subBatch: any, joinUrl: string, classStartTime = ''): Promise<void> {
        try {
            const students = Array.isArray(subBatch.studentId) ? subBatch.studentId : [];
            const batch = subBatch.batchId as any;
            const batchTitle = batch?.title || 'Extra Class';

            logger.info(`Sending reminders to ${students.length} students for subBatch ${subBatch._id} (${batchTitle})`);

            const studentPhones: string[] = [];
            const recipients: ClassLinkRecipient[] = [];

            // Extract phone numbers from student profiles
            for (const student of students) {
                if (typeof student === 'object' && student !== null) {
                    const profile = student as any;
                    const phone = profile.phone || profile.contact_number;
                    
                    if (phone) {
                        // Format phone number: remove spaces, dashes, and ensure it starts with country code
                        let formattedPhone = phone.toString().replace(/[\s\-\(\)]/g, '');
                        
                        // If phone doesn't start with country code, assume India (+91)
                        if (!formattedPhone.startsWith('91') && formattedPhone.length === 10) {
                            formattedPhone = '91' + formattedPhone;
                        }
                        
                        studentPhones.push(formattedPhone);
                        recipients.push({ phone: formattedPhone, name: profile.first_name || null, studentId: profile._id ? String(profile._id) : null });
                    }
                }
            }

            if (studentPhones.length === 0) {
                logger.warn(`No valid phone numbers found for subBatch ${subBatch._id}`);
                return;
            }

            logger.info(`Sending WhatsApp reminders to ${studentPhones.length} students for subBatch ${subBatch._id}`);

            // Send bulk reminders asynchronously (don't wait for completion)
            // Sent as a class link: a failure is retried, then support gets the link.
            const classStartAt = istClassStart(new Date(), classStartTime);
            withClassLinkContext({
                course: batch?.course_id?.title || batchTitle,
                batch: batchTitle,
                classTime: classStartAt ? formatClassTime(classStartAt) : (classStartTime || 'today'),
                classStartAt,
                link: joinUrl,
                recipients
            }, () => SendReminderService.sendBulkReminders(studentPhones, joinUrl))
                .then(result => {
                    if (result.success) {
                        logger.info(`SubBatch ${subBatch._id} - WhatsApp reminders sent successfully: ${result.message}`);
                    } else {
                        logger.error(`SubBatch ${subBatch._id} - Some WhatsApp reminders failed: ${result.message}`);
                    }
                })
                .catch(error => {
                    logger.error(`SubBatch ${subBatch._id} - Error sending WhatsApp reminders: ${error}`);
                });
        } catch (error: any) {
            logger.error(`Error sending reminders to subBatch students: ${error.message}`);
        }
    }

    /**
     * Delete subBatches whose endDate has passed.
     */
    private async deleteExpiredSubBatches(): Promise<void> {
        try {
            const now = new Date();
            now.setHours(0, 0, 0, 0);

            const result = await SubBatch.deleteMany({ endDate: { $lt: now } });

            if (result.deletedCount > 0) {
                logger.info(`Expired subBatch cleanup: deleted ${result.deletedCount} subBatch(es)`);
            } else {
                logger.info('Expired subBatch cleanup: no expired subBatches found');
            }
        } catch (error: any) {
            logger.error(`Error deleting expired subBatches: ${error.message}`);
        }
    }

    /**
     * Convert time string (HH:MM) to minutes since midnight
     */
    private timeToMinutes(time: string): number {
        const [hours, minutes] = time.split(':').map(Number);
        return hours * 60 + minutes;
    }
}

export default SubBatchReminderAutomationService;

