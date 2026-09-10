import 'dotenv/config';
import cron from 'node-cron';
import { env } from '@/config/configurations';
import Enrollment from '@/models/EnrollmentAndStudentManagement/enrollments.model';
import '@/models/Profile/profile.model';
import { sendMsg91WaTemplate } from '@/services/Msg91/sendMsg91Otp.service';
import logger from '@/utils/logger';
import { isAutomationEnabled } from '@/services/AutomationControl/automationControl.service';

/**
 * Post-expiry renewal reminders over WhatsApp (MSG91).
 *
 * When a student's PAID course access (enrollment.expire_date) has lapsed, we
 * nudge them to renew at three points AFTER expiry:
 *   - 1 day after
 *   - 3 days after
 *   - 7 days after
 *
 * Runs once daily. Each stage is sent at most once per enrollment (tracked on
 * the enrollment's `renewal_expired_reminders_sent` array, so it survives
 * restarts and re-runs). Students who have already renewed — i.e. they have
 * another enrollment for the same course that is still active (expire_date in
 * the future) — are skipped so paying customers are never pestered.
 *
 * Delivered via MSG91 using MSG91_WA_RENEWAL_EXPIRED_TEMPLATE:
 *   {{1}} = student first name
 *   {{2}} = stage-specific line (how long ago access expired)
 *   button URL var = the course id (login -> renew/course deep link in the template)
 *
 * This is a reminder-only automation: it never changes enrollment state or
 * access (that is owned by the separate enrollment-expiration automation).
 */

// Each stage: how many days after expiry it fires, the key persisted to dedupe,
// and the line shown as the second body variable.
const STAGES: Array<{ key: string; daysAfter: number; line: string }> = [
    { key: '1d', daysAfter: 1, line: 'Your Pregnancy101 course has expired — your access ended yesterday.' },
    { key: '3d', daysAfter: 3, line: "Your Pregnancy101 course has expired — it's been 3 days since your access ended." },
    { key: '7d', daysAfter: 7, line: "Your Pregnancy101 course has expired — it's been a week since your access ended." }
];

export class RenewalExpiredReminderAutomationService {
    private static instance: RenewalExpiredReminderAutomationService;
    private isRunning = false;
    private cronTask: ReturnType<typeof cron.schedule> | null = null;

    private constructor() {}

    public static getInstance(): RenewalExpiredReminderAutomationService {
        if (!RenewalExpiredReminderAutomationService.instance) {
            RenewalExpiredReminderAutomationService.instance = new RenewalExpiredReminderAutomationService();
        }
        return RenewalExpiredReminderAutomationService.instance;
    }

    public startAutomation(): void {
        if (this.isRunning) {
            logger.warn('Renewal expired reminder automation service is already running');
            return;
        }
        // Once daily at 10:00 AM IST — a reasonable hour for a renewal nudge.
        this.cronTask = cron.schedule('0 10 * * *', async () => {
            logger.info('Running daily post-expiry renewal reminder check...');
            await this.checkAndSend();
        }, { timezone: 'Asia/Kolkata' });

        this.isRunning = true;
        logger.info('Renewal expired reminder automation enabled - runs daily at 10 AM IST (1 / 3 / 7 days after expiry)');
    }

    public stopAutomation(): void {
        if (!this.isRunning) {
            logger.warn('Renewal expired reminder automation service is not running');
            return;
        }
        if (this.cronTask) {
            this.cronTask.stop();
            this.cronTask = null;
        }
        this.isRunning = false;
        logger.info('Renewal expired reminder automation service stopped');
    }

    /** Public so it can be triggered manually for testing. */
    public async checkAndSend(): Promise<void> {
        try {
            if (!(await isAutomationEnabled('renewal_expired_reminders'))) {
                logger.info('Renewal expired reminders automation is disabled — skipping this run.');
                return;
            }

            const now = new Date();
            // Today at local (IST) midnight — the server runs in IST.
            const todayLocal = new Date(now.getFullYear(), now.getMonth(), now.getDate());

            for (const stage of STAGES) {
                // The enrollment must have expired exactly `daysAfter` days ago:
                // expire_date falls on the single calendar day [start, end).
                const start = new Date(todayLocal);
                start.setDate(start.getDate() - stage.daysAfter);
                const end = new Date(start);
                end.setDate(end.getDate() + 1);

                const enrollments = await Enrollment.find({
                    expire_date: { $gte: start, $lt: end },
                    is_trial: { $ne: true },              // trials are handled by the trial-reminder automation
                    payment_status: { $ne: 'unpaid' },     // only previously-paid access
                    // Mandate customers are excluded: their renewal is automatic,
                    // so "your course expired, tap Renew Package" is both the wrong
                    // instruction and actively alarming — and it would fire during
                    // the grace window while a debit is still settling.
                    billing_mode: { $ne: 'recurring' },
                    renewal_expired_reminders_sent: { $ne: stage.key }
                })
                    .populate('student_id', 'first_name phone')
                    .lean();

                logger.info(`Renewal reminder [${stage.key}]: ${enrollments.length} enrollment(s) expired ${stage.daysAfter} day(s) ago`);

                for (const enrollment of enrollments as any[]) {
                    try {
                        const student = enrollment.student_id;
                        const phone = student?.phone;
                        if (!phone) continue;

                        // Skip if the student has already renewed this course (another
                        // enrollment for the same course whose access is still valid).
                        const renewed = await Enrollment.exists({
                            _id: { $ne: enrollment._id },
                            student_id: enrollment.student_id,
                            course_id: enrollment.course_id,
                            expire_date: { $gt: now }
                        });
                        if (renewed) {
                            logger.info(`Renewal reminder [${stage.key}] skipped for enrollment ${enrollment._id} — student already renewed this course`);
                            continue;
                        }

                        const name = (student?.first_name || '').trim() || 'there';
                        const courseId = enrollment.course_id?.toString();

                        // The renewal flow needs enrollmentId + courseId + studentId, which a
                        // single WhatsApp button variable can't carry — so the template's button
                        // is a STATIC link to the enrolled-courses page (via login), where the
                        // per-course "Renew" button builds the correct /renew URL. No button var.
                        const result = await sendMsg91WaTemplate(phone, env.msg91WaRenewalExpiredTemplate, {
                            bodyValues: [name, stage.line],
                        });

                        if (result.success) {
                            // Persist the stage so it isn't sent again.
                            await Enrollment.updateOne(
                                { _id: enrollment._id },
                                { $addToSet: { renewal_expired_reminders_sent: stage.key } }
                            );
                            logger.info(`Renewal reminder '${stage.key}' sent to ${phone} (course ${courseId})`);
                        } else {
                            logger.error(`Renewal reminder '${stage.key}' FAILED for ${phone}: ${result.message} — will retry next run`);
                        }
                    } catch (error: any) {
                        logger.error(`Error processing renewal reminder for enrollment ${enrollment?._id}: ${error.message}`);
                    }
                }
            }
        } catch (error: any) {
            logger.error(`Error in renewal expired reminder checkAndSend: ${error.message}`);
        }
    }
}

export default RenewalExpiredReminderAutomationService;
