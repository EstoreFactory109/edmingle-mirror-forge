import 'dotenv/config';
import cron from 'node-cron';
import { env } from '@/config/configurations';
import Enrollment from '@/models/EnrollmentAndStudentManagement/enrollments.model';
import '@/models/Profile/profile.model';
import { sendMsg91WaTemplate } from '@/services/Msg91/sendMsg91Otp.service';
import logger from '@/utils/logger';
import { isAutomationEnabled } from '@/services/AutomationControl/automationControl.service';

/**
 * Sends free-trial purchase reminders over WhatsApp at three points before a
 * 7-day trial ends:
 *   - day 4  (~3 days left)
 *   - day 6  (~1 day left)
 *   - ~3 hours before the trial expires
 *
 * Runs hourly. Each stage is sent at most once per trial (tracked on the
 * enrollment's trial_reminders_sent array, so it survives restarts). Stops as
 * soon as the trial is purchased (payment_status becomes 'paid').
 *
 * Delivered via MSG91 (MSG91_WA_TRIAL_TEMPLATE):
 *   {{1}} = student first name
 *   {{2}} = urgency line (per stage)
 *   button URL var = the course id (login -> course deep link in the template)
 */

// Each stage with the urgency line and the hours-until-expiry window it applies to.
const STAGES: Array<{ key: string; maxHoursLeft: number; line: string }> = [
    { key: '3h',   maxHoursLeft: 3,  line: 'Your free trial ends in about 3 hours.' },
    { key: 'day6', maxHoursLeft: 24, line: 'Only 1 day left in your free trial.' },
    { key: 'day4', maxHoursLeft: 72, line: "You're on day 4 of your 7-day free trial — 3 days left." }
];

export class TrialReminderAutomationService {
    private static instance: TrialReminderAutomationService;
    private isRunning = false;
    private cronTask: ReturnType<typeof cron.schedule> | null = null;

    private constructor() {}

    public static getInstance(): TrialReminderAutomationService {
        if (!TrialReminderAutomationService.instance) {
            TrialReminderAutomationService.instance = new TrialReminderAutomationService();
        }
        return TrialReminderAutomationService.instance;
    }

    public startAutomation(): void {
        if (this.isRunning) {
            logger.warn('Trial reminder automation service is already running');
            return;
        }
        // Hourly — fine-grained enough for the 3-hours-before-end reminder.
        this.cronTask = cron.schedule('0 * * * *', async () => {
            logger.info('Running hourly free-trial reminder check...');
            await this.checkAndSend();
        });
        this.isRunning = true;
        logger.info('Trial reminder automation enabled - runs hourly (day 4, day 6, 3h-before-end)');
    }

    public stopAutomation(): void {
        if (!this.isRunning) {
            logger.warn('Trial reminder automation service is not running');
            return;
        }
        if (this.cronTask) {
            this.cronTask.stop();
            this.cronTask = null;
        }
        this.isRunning = false;
        logger.info('Trial reminder automation service stopped');
    }

    /** Public so it can be triggered manually for testing. */
    public async checkAndSend(): Promise<void> {
        try {
            if (!(await isAutomationEnabled('trial_reminders'))) {
                logger.info('Trial reminders automation is disabled — skipping this run.');
                return;
            }
            const now = new Date();

            // Active, not-yet-expired, not-yet-purchased trial enrollments.
            const trials = await Enrollment.find({
                is_trial: true,
                status: 'active',
                payment_status: { $ne: 'paid' },
                expire_date: { $gt: now }
            })
                .populate('student_id', 'first_name phone')
                .lean();

            logger.info(`Trial reminder check: ${trials.length} active trial(s)`);

            for (const trial of trials as any[]) {
                try {
                    const student = trial.student_id;
                    const phone = student?.phone;
                    if (!phone) continue;

                    const expire = new Date(trial.expire_date);
                    const hoursLeft = (expire.getTime() - now.getTime()) / (1000 * 60 * 60);
                    if (hoursLeft <= 0) continue;

                    // The single applicable stage = the tightest window the trial currently falls in.
                    const stage = STAGES.find(s => hoursLeft <= s.maxHoursLeft);
                    if (!stage) continue; // more than 3 days left — nothing yet

                    const alreadySent: string[] = trial.trial_reminders_sent || [];
                    if (alreadySent.includes(stage.key)) continue;

                    const name = (student?.first_name || '').trim() || 'there';
                    const courseId = trial.course_id?.toString();

                    const result = await sendMsg91WaTemplate(phone, env.msg91WaTrialTemplate, {
                        bodyValues: [name, stage.line],
                        buttonValue: courseId
                    });

                    if (result.success) {
                        // Persist the stage so it isn't sent again (survives restarts).
                        await Enrollment.updateOne(
                            { _id: trial._id },
                            { $addToSet: { trial_reminders_sent: stage.key } }
                        );
                        logger.info(`Trial reminder '${stage.key}' sent to ${phone} (course ${courseId})`);
                    } else {
                        logger.error(`Trial reminder '${stage.key}' FAILED for ${phone}: ${result.message} — will retry next hour`);
                    }
                } catch (error: any) {
                    logger.error(`Error processing trial reminder for enrollment ${trial?._id}: ${error.message}`);
                }
            }
        } catch (error: any) {
            logger.error(`Error in trial reminder checkAndSend: ${error.message}`);
        }
    }
}

export default TrialReminderAutomationService;
