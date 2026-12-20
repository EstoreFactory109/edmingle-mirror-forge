import 'dotenv/config';
import cron from 'node-cron';
import SubBatch from '@/models/Courses/subBatch.model';
import PermanentZoomMeeting from '@/models/Meeting/permanent_zoom_meeting.model';
import SendReminderService from '@/services/Whatsapp/sendReminder.service';
import logger from '@/utils/logger';
import { isAutomationEnabled } from '@/services/AutomationControl/automationControl.service';
import { formatClassTime, withClassLinkContext, type ClassLinkRecipient } from '@/services/Msg91/sendContext';

export class DemoClassReminderAutomationService {
    private static instance: DemoClassReminderAutomationService;
    private isRunning = false;
    private cronTask: ReturnType<typeof cron.schedule> | null = null;

    private constructor() {}

    public static getInstance(): DemoClassReminderAutomationService {
        if (!DemoClassReminderAutomationService.instance) {
            DemoClassReminderAutomationService.instance = new DemoClassReminderAutomationService();
        }
        return DemoClassReminderAutomationService.instance;
    }

    public startAutomation(): void {
        if (this.isRunning) {
            logger.warn('Demo Class reminder automation service is already running');
            return;
        }

        logger.info('Starting Demo Class reminder automation service...');

        // Every Thursday at 6:30 PM IST — first reminder
        cron.schedule('30 18 * * 4', async () => {
            logger.info('Running scheduled Demo Class reminder (Thursday 6:30 PM)...');
            await this.sendDemoClassReminders();
        }, { timezone: 'Asia/Kolkata' });

        // Every Thursday at 6:45 PM IST — second reminder
        cron.schedule('45 18 * * 4', async () => {
            logger.info('Running scheduled Demo Class reminder (Thursday 6:45 PM)...');
            await this.sendDemoClassReminders();
        }, { timezone: 'Asia/Kolkata' });

        logger.info('Demo Class reminder automation enabled - runs every Thursday at 6:30 PM and 6:45 PM IST');
        this.isRunning = true;
        logger.info('Demo Class reminder automation service started successfully');
    }

    public stopAutomation(): void {
        if (!this.isRunning) {
            logger.warn('Demo Class reminder automation service is not running');
            return;
        }

        if (this.cronTask) {
            this.cronTask.stop();
            this.cronTask = null;
        }

        this.isRunning = false;
        logger.info('Demo Class reminder automation service stopped');
    }

    /**
     * Fetch the permanent Demo Class meeting join link, find all active subBatch students,
     * and send WhatsApp reminders with the join URL.
     */
    private async sendDemoClassReminders(): Promise<void> {
        try {
            if (!(await isAutomationEnabled('demo_class_reminders'))) {
                logger.info('Demo class reminders automation is disabled — skipping this run.');
                return;
            }
            const meeting = await PermanentZoomMeeting.findOne({ is_active: true, topic: 'Demo Class' });

            if (!meeting) {
                logger.error('No active permanent Demo Class meeting found — skipping reminders');
                return;
            }

            const joinUrl = meeting.join_url;
            logger.info(`Demo Class join URL: ${joinUrl}`);

            const now = new Date();

            // Get all active subBatches (current date between startDate and endDate)
            const activeSubBatches = await SubBatch.find({
                startDate: { $lte: now },
                endDate: { $gte: now },
            }).populate('studentId', 'first_name last_name phone');

            if (activeSubBatches.length === 0) {
                logger.info('No active subBatches found — no reminders to send');
                return;
            }

            // Collect unique phone numbers across all active subBatches
            const phoneSet = new Set<string>();
            const recipients = new Map<string, ClassLinkRecipient>();

            for (const subBatch of activeSubBatches) {
                const students = Array.isArray(subBatch.studentId) ? subBatch.studentId : [];

                for (const student of students) {
                    if (typeof student === 'object' && student !== null) {
                        const profile = student as any;
                        const phone: string | undefined = profile.phone || profile.contact_number;

                        if (phone) {
                            let formatted = phone.toString().replace(/[\s\-\(\)]/g, '');
                            if (!formatted.startsWith('91') && formatted.length === 10) {
                                formatted = '91' + formatted;
                            }
                            phoneSet.add(formatted);
                            if (!recipients.has(formatted)) recipients.set(formatted, { phone: formatted, name: profile.first_name || null, studentId: profile._id ? String(profile._id) : null });
                        }
                    }
                }
            }

            const phoneNumbers = Array.from(phoneSet);

            if (phoneNumbers.length === 0) {
                logger.warn('No valid phone numbers found across active subBatches');
                return;
            }

            logger.info(`Sending Demo Class join link to ${phoneNumbers.length} students from ${activeSubBatches.length} active subBatches`);

            // Reminders go 30 and 15 minutes before the 7:00 PM IST demo class.
            // Sent as a class link: a failure is retried, then support gets the link.
            const classStartAt = new Date(`${now.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })}T19:00:00+05:30`);
            withClassLinkContext({
                course: 'Demo Class',
                batch: null,
                classTime: formatClassTime(classStartAt),
                classStartAt,
                link: joinUrl,
                recipients: Array.from(recipients.values())
            }, () => SendReminderService.sendBulkReminders(phoneNumbers, joinUrl))
                .then(result => {
                    if (result.success) {
                        logger.info(`Demo Class reminders sent successfully: ${result.message}`);
                    } else {
                        logger.error(`Some Demo Class reminders failed: ${result.message}`);
                    }
                })
                .catch(error => {
                    logger.error(`Error sending Demo Class reminders: ${error}`);
                });
        } catch (error: any) {
            logger.error(`Error in sendDemoClassReminders: ${error.message}`);
        }
    }

    /**
     * Manual trigger for testing outside the Thursday 3 PM window.
     */
    public async manualTriggerDemoClassReminders(): Promise<void> {
        logger.info('Manual trigger: Sending Demo Class reminders...');
        await this.sendDemoClassReminders();
    }
}

export default DemoClassReminderAutomationService.getInstance();
