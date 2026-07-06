import 'dotenv/config';
import cron from 'node-cron';
import { env } from '@/config/configurations';
import ExtraClass from '@/models/Courses/extraClass.model';
import '@/models/Profile/profile.model';
import { sendMsg91WaTemplate } from '@/services/Msg91/sendMsg91Otp.service';
import { isAutomationEnabled } from '@/services/AutomationControl/automationControl.service';
import { formatTime12h, subtractHours, weekdayName } from '@/utils/extraClassRecurrence';
import logger from '@/utils/logger';

/**
 * Q&A question-form reminder for PERMANENT extra classes.
 *
 * For each generated occurrence of a permanent class that has Q&A enabled, this sends a
 * WhatsApp message (MSG91) to the class's selected students TWO DAYS BEFORE the session,
 * sharing the question-form link. The submission cutoff shown in the message is 2 hours
 * before the class start (e.g. a 10:00 AM class → "8:00 AM").
 *
 * MSG91 template MSG91_WA_QA_FORM_TEMPLATE — 7 body vars:
 *   {{1}} day, {{2}} day, {{3}} start time, {{4}} end time, {{5}} day, {{6}} cutoff, {{7}} form link
 *
 * Runs daily at 9 AM IST; only the occurrences dated exactly 2 days out are targeted, and
 * each occurrence is sent once (qa_reminder_sent flag).
 */
export class ExtraClassQaReminderAutomationService {
    private static instance: ExtraClassQaReminderAutomationService;
    private isRunning = false;
    private cronTask: ReturnType<typeof cron.schedule> | null = null;

    private constructor() {}

    public static getInstance(): ExtraClassQaReminderAutomationService {
        if (!ExtraClassQaReminderAutomationService.instance) {
            ExtraClassQaReminderAutomationService.instance = new ExtraClassQaReminderAutomationService();
        }
        return ExtraClassQaReminderAutomationService.instance;
    }

    public startAutomation(): void {
        if (this.isRunning) {
            logger.warn('Extra class Q&A reminder automation is already running');
            return;
        }
        // 9 AM IST daily — targets sessions two days ahead.
        this.cronTask = cron.schedule('0 9 * * *', async () => {
            logger.info('Running daily extra-class Q&A reminder check...');
            await this.checkAndSend();
        }, { timezone: 'Asia/Kolkata' });

        this.isRunning = true;
        logger.info('Extra class Q&A reminder automation enabled - runs daily at 9 AM IST (2 days before each session)');
    }

    public stopAutomation(): void {
        if (this.cronTask) {
            this.cronTask.stop();
            this.cronTask = null;
        }
        this.isRunning = false;
        logger.info('Extra class Q&A reminder automation service stopped');
    }

    /** Public so it can be triggered manually for testing. */
    public async checkAndSend(): Promise<void> {
        try {
            if (!(await isAutomationEnabled('extra_class_qa_reminders'))) {
                logger.info('Extra class Q&A reminders automation is disabled — skipping this run.');
                return;
            }

            // Target the day exactly 2 days from now.
            const now = new Date();
            const dayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 2);
            const dayEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 2, 23, 59, 59, 999);

            const occurrences = await ExtraClass.find({
                parent_extra_class_id: { $ne: null }, // permanent occurrences only
                qa_form_enabled: true,
                qa_reminder_sent: { $ne: true },
                date: { $gte: dayStart, $lte: dayEnd },
            }).populate('student_id', 'first_name phone').lean();

            if (occurrences.length === 0) {
                logger.info('Extra class Q&A reminder: no Q&A-enabled sessions in 2 days.');
                return;
            }

            logger.info(`Extra class Q&A reminder: ${occurrences.length} session(s) in 2 days.`);

            for (const occ of occurrences as any[]) {
                try {
                    const formLink = (occ.qa_form_link || '').trim();
                    if (!formLink || !occ.start_time || !occ.end_time || !occ.date) {
                        logger.warn(`Q&A reminder: occurrence ${occ._id} missing form link / time — skipping.`);
                        continue;
                    }

                    const day = weekdayName(new Date(occ.date));
                    const startStr = formatTime12h(occ.start_time);
                    const endStr = formatTime12h(occ.end_time);
                    const cutoffStr = formatTime12h(subtractHours(occ.start_time, 2));
                    // Matches template order: [day, day, start, end, day, cutoff, formLink]
                    const bodyValues = [day, day, startStr, endStr, day, cutoffStr, formLink];

                    const students = Array.isArray(occ.student_id) ? occ.student_id : [];
                    for (const student of students as any[]) {
                        const phone = student?.phone;
                        if (!phone) continue;
                        sendMsg91WaTemplate(phone, env.msg91WaQaFormTemplate, { bodyValues })
                            .then((result) => {
                                if (result.success) {
                                    logger.info(`Q&A reminder sent to ${phone} for occurrence ${occ._id}`);
                                } else {
                                    logger.error(`Q&A reminder FAILED for ${phone}: ${result.message}`);
                                }
                            })
                            .catch((error) => logger.error(`Q&A reminder error for ${phone}: ${error}`));
                    }

                    // Mark as sent regardless of individual failures (one attempt per occurrence).
                    await ExtraClass.updateOne({ _id: occ._id }, { $set: { qa_reminder_sent: true } });
                } catch (error: any) {
                    logger.error(`Error processing Q&A reminder for occurrence ${occ?._id}: ${error.message}`);
                }
            }
        } catch (error: any) {
            logger.error(`Error in extra class Q&A reminder checkAndSend: ${error.message}`);
        }
    }
}

export default ExtraClassQaReminderAutomationService;
