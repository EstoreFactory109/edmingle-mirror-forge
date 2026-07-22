import 'dotenv/config';
import cron from 'node-cron';
import BatchSchedule from '@/models/Courses/batch_schedules';
import Batch from '@/models/Courses/batches.model';
import Enrollment from '@/models/EnrollmentAndStudentManagement/enrollments.model';
import '@/models/Profile/profile.model';
import { isEnrollmentExpired } from '@/utils/enrollmentExpiration';
import SendReminderService from '@/services/Whatsapp/sendReminder.service';
import logger from '@/utils/logger';
import { isAutomationEnabled } from '@/services/AutomationControl/automationControl.service';

/**
 * Sends WhatsApp class reminders 30 minutes and 15 minutes before each
 * scheduled batch class.
 *
 * - Runs every 5 minutes.
 * - For each batch schedule on today's weekday whose batch is currently active
 *   (start_date <= today <= end_date) and has a Zoom join link, it sends a
 *   reminder when the class is ~30 min away and again when it is ~15 min away.
 * - Reminders go only to students with active, non-expired enrollments.
 * - Idempotent: each (schedule, date, offset) sends at most once, so repeated
 *   cron ticks within a window never double-send. The in-memory marker set is
 *   cleared daily (keys are date-scoped).
 *
 * This is the single source of batch class reminders — the meeting-creation
 * flow no longer sends them, so there are no duplicate messages.
 */
export class BatchReminderAutomationService {
    private static instance: BatchReminderAutomationService;
    private isRunning = false;
    private cronTask: ReturnType<typeof cron.schedule> | null = null;
    // Tracks reminders already sent today, keyed by `${scheduleId}:${dateStr}:${offset}`.
    private sentReminders: Set<string> = new Set();
    private sentRemindersDate = '';

    private constructor() {}

    public static getInstance(): BatchReminderAutomationService {
        if (!BatchReminderAutomationService.instance) {
            BatchReminderAutomationService.instance = new BatchReminderAutomationService();
        }
        return BatchReminderAutomationService.instance;
    }

    public startAutomation(): void {
        if (this.isRunning) {
            logger.warn('Batch reminder automation service is already running');
            return;
        }

        logger.info('Starting batch reminder automation service...');

        // Run every 5 minutes to catch the 30-min and 15-min reminder windows.
        this.cronTask = cron.schedule('*/5 * * * *', async () => {
            logger.info('Running scheduled batch reminder check...');
            await this.checkAndSendBatchReminders();
        });

        this.isRunning = true;
        logger.info('Batch reminder automation enabled - runs every 5 minutes (30 & 15 min before class)');
    }

    public stopAutomation(): void {
        if (!this.isRunning) {
            logger.warn('Batch reminder automation service is not running');
            return;
        }
        if (this.cronTask) {
            this.cronTask.stop();
            this.cronTask = null;
        }
        this.isRunning = false;
        logger.info('Batch reminder automation service stopped');
    }

    private async checkAndSendBatchReminders(): Promise<void> {
        try {
            if (!(await isAutomationEnabled('class_reminders'))) {
                logger.info('Class reminders automation is disabled — skipping this run.');
                return;
            }
            const now = new Date();
            const currentDayOfWeek = now.getDay();
            const currentMinutes = now.getHours() * 60 + now.getMinutes();
            const dateStr = `${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()}`;

            // Reset the dedup set when the day rolls over.
            if (this.sentRemindersDate !== dateStr) {
                this.sentReminders.clear();
                this.sentRemindersDate = dateStr;
            }

            const todayDate = new Date(now.getFullYear(), now.getMonth(), now.getDate());

            // All schedules for today's weekday, with batch + course + students.
            const todaySchedules = await BatchSchedule.find({ day_of_week: currentDayOfWeek })
                .populate({
                    path: 'batch_id',
                    select: 'title course_id zoom_join_url start_date end_date students',
                    populate: [
                        { path: 'course_id', select: 'title types' },
                        { path: 'students', select: 'first_name last_name phone contact_number' }
                    ]
                });

            for (const schedule of todaySchedules) {
                try {
                    const batch = schedule.batch_id as any;
                    if (!batch) continue;

                    // Batch must be active today.
                    if (!this.isBatchActiveToday(batch, todayDate)) continue;

                    const courseType = batch.course_id?.types;
                    const reminderLink = courseType === 'webinar'
                        ? schedule.webinar_link
                        : batch.zoom_join_url;

                    // Must have a meeting/webinar link to share.
                    if (!reminderLink) continue;

                    const scheduleMinutes = this.timeToMinutes(schedule.start_time);
                    const minutesUntil = scheduleMinutes - currentMinutes;

                    // Determine which reminder window we're in (if any).
                    let offset: 30 | 15 | null = null;
                    if (minutesUntil > 15 && minutesUntil <= 30) {
                        offset = 30;
                    } else if (minutesUntil > 0 && minutesUntil <= 15) {
                        offset = 15;
                    }
                    if (offset === null) continue;

                    const key = `${schedule._id}:${dateStr}:${offset}`;
                    if (this.sentReminders.has(key)) continue;

                    const phones = await this.getActiveStudentPhones(batch, courseType);
                    if (phones.length === 0) {
                        // No active students with a phone right now. Don't mark — if an
                        // enrollment changes within the window, a later tick can still send.
                        continue;
                    }

                    logger.info(
                        `Batch reminder (${offset} min before) for "${batch.title}" at ${schedule.start_time} → ${phones.length} student(s)`
                    );

                    // Optimistically mark BEFORE sending so two near-simultaneous ticks can't
                    // both send. But if the send fails, UN-mark so the next tick (still inside
                    // this window) retries — a transient failure must not permanently skip the
                    // reminder.
                    this.sentReminders.add(key);

                    SendReminderService.sendBulkReminders(phones, reminderLink)
                        .then(result => {
                            if (result.success) {
                                logger.info(`Batch ${batch._id} ${offset}-min reminders sent: ${result.message}`);
                            } else {
                                this.sentReminders.delete(key);
                                logger.error(`Batch ${batch._id} ${offset}-min reminders FAILED, will retry next tick: ${result.message}`);
                            }
                        })
                        .catch(error => {
                            this.sentReminders.delete(key);
                            logger.error(`Batch ${batch._id} ${offset}-min reminder ERROR, will retry next tick: ${error}`);
                        });
                } catch (error: any) {
                    logger.error(`Error processing schedule ${schedule?._id} for batch reminder: ${error.message}`);
                }
            }
        } catch (error: any) {
            logger.error(`Error in checkAndSendBatchReminders: ${error.message}`);
        }
    }

    /**
     * Returns phone numbers of students with active, non-expired enrollments
     * in this batch's course.
     *
     * Live/video courses are ROSTER-driven: a student only receives a reminder
     * once an admin has assigned them to this specific batch (batch.students),
     * because a course can run several batches at different times.
     *
     * Webinar courses are ENROLLMENT-driven: a webinar is a single session that
     * every enrolled student attends, so requiring a manual per-batch roster
     * assignment just meant nobody ever got the reminder. For webinars we send
     * to everyone with an active, non-expired enrollment in the course.
     */
    private async getActiveStudentPhones(batch: any, courseType?: string): Promise<string[]> {
        const courseId = batch.course_id?._id ?? batch.course_id;
        if (!courseId) return [];

        if (courseType === 'webinar') {
            return this.getEnrolledStudentPhones(courseId);
        }

        const students: any[] = Array.isArray(batch.students) ? batch.students : [];
        if (students.length === 0) return [];

        const studentIds = students.map((s: any) => s._id);
        const enrollments = await Enrollment.find({
            student_id: { $in: studentIds },
            course_id: courseId
        }).select('student_id expire_date status');

        const activeStudentIds = new Set(
            enrollments
                .filter(e => !isEnrollmentExpired(e) && e.status !== 'inactive')
                .map(e => e.student_id.toString())
        );

        const phones: string[] = [];
        for (const student of students) {
            if (!activeStudentIds.has(student._id.toString())) continue;
            const phone = student.phone || student.contact_number;
            if (phone) phones.push(phone.toString());
        }
        return phones;
    }

    /**
     * All phone numbers for students with an active, non-expired enrollment in
     * the course — independent of any batch roster. Used for webinar courses.
     */
    private async getEnrolledStudentPhones(courseId: any): Promise<string[]> {
        const enrollments = await Enrollment.find({ course_id: courseId })
            .select('student_id expire_date status')
            .populate('student_id', 'phone contact_number');

        const phones: string[] = [];
        const seen = new Set<string>();
        for (const enrollment of enrollments as any[]) {
            if (isEnrollmentExpired(enrollment) || enrollment.status === 'inactive') continue;
            const student = enrollment.student_id;
            if (!student) continue;
            const phone = student.phone || student.contact_number;
            if (!phone) continue;
            const p = phone.toString();
            // A student may hold more than one enrollment for the same course
            // (e.g. after a renewal) — only remind them once.
            if (seen.has(p)) continue;
            seen.add(p);
            phones.push(p);
        }
        return phones;
    }

    /**
     * Active when today's date is within [start_date, end_date] inclusive.
     * Handles both string ("YYYY-MM-DD") and Date storage formats.
     */
    private isBatchActiveToday(batch: any, todayDate: Date): boolean {
        const toDateOnly = (d: any): Date => {
            if (typeof d === 'string') {
                const [y, m, day] = d.split('-').map(Number);
                return new Date(y, m - 1, day);
            }
            const dt = new Date(d);
            dt.setHours(0, 0, 0, 0);
            return dt;
        };
        if (!batch.start_date || !batch.end_date) return false;
        const start = toDateOnly(batch.start_date);
        const end = toDateOnly(batch.end_date);
        return todayDate >= start && todayDate <= end;
    }

    private timeToMinutes(time: string): number {
        const [hours, minutes] = time.split(':').map(Number);
        return hours * 60 + minutes;
    }
}

export default BatchReminderAutomationService;
