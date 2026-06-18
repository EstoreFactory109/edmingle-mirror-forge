import 'dotenv/config';
import cron from 'node-cron';
import { env } from '@/config/configurations';
import Profile from '@/models/Profile/profile.model';
import { sendMsg91WaTemplate } from '@/services/Msg91/sendMsg91Otp.service';
import logger from '@/utils/logger';
import { isAutomationEnabled } from '@/services/AutomationControl/automationControl.service';

/**
 * Sends a one-time "Enroll Now" WhatsApp message 5 weeks AFTER a student's
 * Estimated Due Date (EDD = profile.due_date).
 *
 * Eligibility: role=student, verified, has a due_date and a phone. (All
 * students with a due date — no enrollment filter.)
 *
 * Fires on exactly EDD + 5 weeks (35 days). Exact-day matching means it is
 * sent once and never back-fills for due dates already more than 5 weeks past.
 *
 * Delivered via MSG91 using MSG91_WA_POSTDUE_TEMPLATE:
 *   {{1}} (body)  = student first name
 *   button URL var = course id (MSG91_WA_POSTDUE_COURSE_ID). The template's
 *   button base URL routes through login so the user signs in (if needed)
 *   and is then redirected to the course, e.g.:
 *   https://app.pregnancy101.in/auth/login?returnTo=/course/{{1}}
 */
const WEEKS_AFTER_DUE = 5;

export class PostDueEnrollAutomationService {
    private static instance: PostDueEnrollAutomationService;
    private isRunning = false;
    private cronTask: ReturnType<typeof cron.schedule> | null = null;
    private sentToday: Set<string> = new Set();
    private sentTodayDate = '';

    private constructor() {}

    public static getInstance(): PostDueEnrollAutomationService {
        if (!PostDueEnrollAutomationService.instance) {
            PostDueEnrollAutomationService.instance = new PostDueEnrollAutomationService();
        }
        return PostDueEnrollAutomationService.instance;
    }

    public startAutomation(): void {
        if (this.isRunning) {
            logger.warn('Post-due enroll automation service is already running');
            return;
        }

        // Once daily at 9:00 AM IST.
        this.cronTask = cron.schedule('0 9 * * *', async () => {
            logger.info('Running daily post-due enroll check...');
            await this.checkAndSend();
        }, { timezone: 'Asia/Kolkata' });

        this.isRunning = true;
        logger.info(`Post-due enroll automation enabled - runs daily at 9 AM IST (EDD + ${WEEKS_AFTER_DUE} weeks)`);
    }

    public stopAutomation(): void {
        if (!this.isRunning) {
            logger.warn('Post-due enroll automation service is not running');
            return;
        }
        if (this.cronTask) {
            this.cronTask.stop();
            this.cronTask = null;
        }
        this.isRunning = false;
        logger.info('Post-due enroll automation service stopped');
    }

    /** Public so it can be triggered manually for testing. */
    public async checkAndSend(): Promise<void> {
        try {
            if (!(await isAutomationEnabled('post_due_enroll'))) {
                logger.info('Post-due enroll automation is disabled — skipping this run.');
                return;
            }
            const now = new Date();
            const todayKey = `${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()}`;
            if (this.sentTodayDate !== todayKey) {
                this.sentToday.clear();
                this.sentTodayDate = todayKey;
            }
            const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();

            const students = await Profile.find({
                role: 'student',
                verified: true,
                due_date: { $ne: null },
                phone: { $nin: [null, ''] }
            }).select('first_name phone due_date').lean();

            logger.info(`Post-due enroll check: ${students.length} student(s) with a due date`);

            for (const student of students as any[]) {
                try {
                    const due = new Date(student.due_date);
                    if (isNaN(due.getTime())) continue;

                    // Target day = EDD + 5 weeks, normalized to local midnight.
                    const target = new Date(due);
                    target.setHours(0, 0, 0, 0);
                    target.setDate(target.getDate() + WEEKS_AFTER_DUE * 7);

                    if (target.getTime() !== today) continue;

                    const key = `${student._id}:postdue:${todayKey}`;
                    if (this.sentToday.has(key)) continue;

                    const name = (student.first_name || '').trim() || 'there';
                    logger.info(`Post-due enroll message for ${name} (${student.phone})`);
                    this.sentToday.add(key); // mark before send; un-mark on failure to allow retry

                    sendMsg91WaTemplate(student.phone, env.msg91WaPostDueTemplate, {
                        bodyValues: [name],
                        buttonValue: env.msg91WaPostDueCourseId
                    })
                        .then(result => {
                            if (result.success) {
                                logger.info(`Post-due enroll message sent to ${student.phone}`);
                            } else {
                                this.sentToday.delete(key);
                                logger.error(`Post-due enroll message FAILED for ${student.phone}: ${result.message}`);
                            }
                        })
                        .catch(error => {
                            this.sentToday.delete(key);
                            logger.error(`Post-due enroll message error for ${student.phone}: ${error}`);
                        });
                } catch (error: any) {
                    logger.error(`Error processing post-due enroll for student ${student?._id}: ${error.message}`);
                }
            }
        } catch (error: any) {
            logger.error(`Error in post-due enroll checkAndSend: ${error.message}`);
        }
    }
}

export default PostDueEnrollAutomationService;
