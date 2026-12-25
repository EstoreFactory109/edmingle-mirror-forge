import 'dotenv/config';
import cron from 'node-cron';
import { env } from '@/config/configurations';
import Course from '@/models/Courses/course.model';
import Curriculum from '@/models/Curriculum/curriculum.model';
import CurriculumSection from '@/models/Curriculum/curriculum_sections.model';
import CurriculumMaterial from '@/models/Curriculum/curriculum_materials.model';
import Enrollment from '@/models/EnrollmentAndStudentManagement/enrollments.model';
import WhatsappLog from '@/models/AuditLog/whatsappLog.model';
import '@/models/Profile/profile.model';
import { sendMsg91WaTemplate, normalizeMobile } from '@/services/Msg91/sendMsg91Otp.service';
import { isAutomationEnabled } from '@/services/AutomationControl/automationControl.service';
import { getISTDateNumber } from '@/utils/istDateUtils';
import logger from '@/utils/logger';
import { materialsUnlockingToday, istDayStart, accessEnded, sessionLabel } from './dailyVideoReminder';

/**
 * "Today's video is live" WhatsApp reminder.
 *
 * Scheduled videos are visible only on their day (day-wise) or from their date
 * (date-wise), so a student who doesn't open the course that day misses them.
 * On every day a course has at least one scheduled video unlocking, this sends
 * one plain reminder (no link) to each student with active access.
 *
 * Opt-in per course: only courses with `daily_video_reminder_enabled: true`.
 *
 * Template: MSG91_WA_DAILY_VIDEO_TEMPLATE (Utility), three body variables:
 *   {{1}} = student first name
 *   {{2}} = course title (the student's enrollment)
 *   {{3}} = today's session title(s), joined with " & "
 * No buttons, no link.
 * If the template is not configured, nothing is sent (safe to deploy early).
 *
 * Reliability: runs every 15 minutes from 7:00 to 11:45 IST instead of once,
 * so a worker restart or leader handover at 7:00 doesn't lose the day. Before
 * sending, it checks the WhatsApp log for a successful send of this template to
 * that phone today, so repeated ticks and restarts never send twice, and a
 * failed send is retried on the next tick.
 */
export class DailyVideoReminderAutomationService {
    private static instance: DailyVideoReminderAutomationService;
    private isRunning = false;
    private cronTask: ReturnType<typeof cron.schedule> | null = null;
    private running = false;
    // Same-process guard for the gap between a send and its log row being written.
    private sentToday: Set<string> = new Set();
    private sentTodayDate = 0;

    private constructor() {}

    public static getInstance(): DailyVideoReminderAutomationService {
        if (!DailyVideoReminderAutomationService.instance) {
            DailyVideoReminderAutomationService.instance = new DailyVideoReminderAutomationService();
        }
        return DailyVideoReminderAutomationService.instance;
    }

    public startAutomation(): void {
        if (this.isRunning) {
            logger.warn('Daily video reminder automation service is already running');
            return;
        }
        this.cronTask = cron.schedule('*/15 7-11 * * *', async () => {
            await this.checkAndSend();
        }, { timezone: 'Asia/Kolkata' });

        this.isRunning = true;
        logger.info('Daily video reminder automation enabled - checks every 15 min, 7:00-11:45 AM IST');
    }

    public stopAutomation(): void {
        if (!this.isRunning) return;
        if (this.cronTask) {
            this.cronTask.stop();
            this.cronTask = null;
        }
        this.isRunning = false;
        logger.info('Daily video reminder automation service stopped');
    }

    /**
     * Public so it can be run by hand. With `dryRun`, it only logs and returns
     * who would be messaged; nothing is sent.
     */
    public async checkAndSend(options: { now?: Date; dryRun?: boolean } = {}): Promise<Array<{ course: string; videos: string[]; recipients: Array<{ name: string; phone: string; alreadySent: boolean }> }>> {
        const now = options.now ?? new Date();
        const dryRun = options.dryRun === true;
        const report: Array<{ course: string; videos: string[]; recipients: Array<{ name: string; phone: string; alreadySent: boolean }> }> = [];

        if (this.running && !dryRun) {
            logger.warn('Daily video reminder: previous run still in progress, skipping this tick');
            return report;
        }
        this.running = !dryRun;

        try {
            if (!(await isAutomationEnabled('daily_video_reminders'))) {
                logger.info('Daily video reminders automation is disabled — skipping this run.');
                return report;
            }
            const template = env.msg91WaDailyVideoTemplate;
            if (!template && !dryRun) {
                logger.warn('Daily video reminder: MSG91_WA_DAILY_VIDEO_TEMPLATE is not set — nothing sent');
                return report;
            }

            const today = getISTDateNumber(now);
            if (this.sentTodayDate !== today) {
                this.sentToday.clear();
                this.sentTodayDate = today;
            }
            const dayStart = istDayStart(now);

            const courses = await Course.find({ daily_video_reminder_enabled: true }).select('_id title').lean();
            for (const course of courses as any[]) {
                try {
                    const courseId = String(course._id);
                    const videos = await this.videosUnlockingToday(courseId, now);
                    if (videos.length === 0) {
                        logger.info(`Daily video reminder: no scheduled video today for "${course.title}"`);
                        continue;
                    }

                    const recipients = await this.activeStudents(courseId, now);
                    const phones = recipients.map((r) => r.phone);
                    const alreadyLogged = new Set<string>(
                        template
                            ? (await WhatsappLog.find({
                                template,
                                success: true,
                                createdAt: { $gte: dayStart },
                                phone: { $in: phones }
                            }).select('phone').lean()).map((row: any) => String(row.phone))
                            : []
                    );

                    const sessionText = sessionLabel(videos);
                    const courseReport = { course: course.title, videos, recipients: [] as Array<{ name: string; phone: string; alreadySent: boolean }> };
                    report.push(courseReport);

                    for (const r of recipients) {
                        const key = `${today}:${r.phone}`;
                        const alreadySent = alreadyLogged.has(r.phone) || this.sentToday.has(key);
                        courseReport.recipients.push({ name: r.name, phone: r.phone, alreadySent });
                        if (alreadySent || dryRun) continue;

                        this.sentToday.add(key);
                        try {
                            const result = await sendMsg91WaTemplate(r.phone, template, {
                                bodyValues: [r.name, String(course.title || '').trim(), sessionText]
                            });
                            if (result.success) {
                                logger.info(`Daily video reminder sent to ${r.phone} ("${course.title}": ${videos.join(', ')})`);
                            } else {
                                this.sentToday.delete(key);
                                logger.error(`Daily video reminder FAILED for ${r.phone}: ${result.message} — will retry next tick`);
                            }
                        } catch (error: any) {
                            this.sentToday.delete(key);
                            logger.error(`Daily video reminder error for ${r.phone}: ${error?.message || error} — will retry next tick`);
                        }
                    }
                } catch (error: any) {
                    logger.error(`Daily video reminder: error for course ${course?._id}: ${error.message}`);
                }
            }
        } catch (error: any) {
            logger.error(`Error in daily video reminder checkAndSend: ${error.message}`);
        } finally {
            if (!dryRun) this.running = false;
        }
        return report;
    }

    /** Titles of the course's scheduled videos that appear today. */
    private async videosUnlockingToday(courseId: string, now: Date): Promise<string[]> {
        const curriculums = await Curriculum.find({
            course_id: courseId,
            display: { $in: ['all', 'student', null] }
        }).select('_id').lean();
        if (curriculums.length === 0) return [];

        const sections = await CurriculumSection.find({ curriculum_id: { $in: curriculums.map((c: any) => c._id) } })
            .select('_id display automation automation_type')
            .lean();

        const titles: string[] = [];
        for (const section of sections as any[]) {
            const materials = await CurriculumMaterial.find({ section_id: section._id })
                .select('title display automate schedule_type schedule_date schedule_days schedule_week_interval schedule_anchor_date')
                .lean();
            titles.push(...materialsUnlockingToday(section, materials as any[], now));
        }
        return titles;
    }

    /** One entry per student with active, non-expired access (normalized phone). */
    private async activeStudents(courseId: string, now: Date): Promise<Array<{ name: string; phone: string }>> {
        const enrollments = await Enrollment.find({ course_id: courseId, status: { $ne: 'inactive' } })
            .populate('student_id', 'first_name phone')
            .lean();

        const byPhone = new Map<string, { name: string; phone: string }>();
        for (const enrollment of enrollments as any[]) {
            if (accessEnded(enrollment.expire_date, now)) continue;
            const student = enrollment.student_id;
            const phone = student?.phone ? normalizeMobile(String(student.phone)) : '';
            if (!phone) continue;
            const name = String(student.first_name || '').trim() || 'there';
            byPhone.set(phone, { name, phone });
        }
        return [...byPhone.values()];
    }
}

export default DailyVideoReminderAutomationService;
