import 'dotenv/config';
import cron from 'node-cron';
import { env } from '@/config/configurations';
import CurriculumSection from '@/models/Curriculum/curriculum_sections.model';
import Curriculum from '@/models/Curriculum/curriculum.model';
import Enrollment from '@/models/EnrollmentAndStudentManagement/enrollments.model';
import '@/models/Profile/profile.model';
import { isEnrollmentExpired } from '@/utils/enrollmentExpiration';
import { sendMsg91WaTemplate } from '@/services/Msg91/sendMsg91Otp.service';
import logger from '@/utils/logger';
import { isAutomationEnabled } from '@/services/AutomationControl/automationControl.service';

/**
 * "Select your video for tomorrow" reminders for automatic_suggestions sections.
 *
 * For a section configured as automation_type='automatic_suggestions' +
 * automation_period='days', the suggested videos unlock at 00:00 on the chosen
 * automation_start_day and stay selectable for 72h. This automation nudges the
 * student to make their selection by sending a WhatsApp reminder at 7 PM IST on
 * the EVENING BEFORE that start day.
 *   e.g. start day = Thursday -> reminder Wednesday 7 PM.
 *
 * Recipients: students with active, non-expired access to the section's course.
 *
 * Delivered via MSG91 using MSG91_WA_VIDEO_SELECTION_TEMPLATE:
 *   {{1}} = student first name
 *   button URL var = course id (login -> /student/courses/{courseId} selection page)
 */
const DAYS_OF_WEEK = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export class VideoSelectionReminderAutomationService {
    private static instance: VideoSelectionReminderAutomationService;
    private isRunning = false;
    private cronTask: ReturnType<typeof cron.schedule> | null = null;
    private sentToday: Set<string> = new Set();
    private sentTodayDate = '';

    private constructor() {}

    public static getInstance(): VideoSelectionReminderAutomationService {
        if (!VideoSelectionReminderAutomationService.instance) {
            VideoSelectionReminderAutomationService.instance = new VideoSelectionReminderAutomationService();
        }
        return VideoSelectionReminderAutomationService.instance;
    }

    public startAutomation(): void {
        if (this.isRunning) {
            logger.warn('Video selection reminder automation service is already running');
            return;
        }
        // Daily at 7:00 PM IST — the evening before each automatic_suggestions start day.
        this.cronTask = cron.schedule('0 19 * * *', async () => {
            logger.info('Running daily video-selection reminder check...');
            await this.checkAndSend();
        }, { timezone: 'Asia/Kolkata' });

        this.isRunning = true;
        logger.info('Video selection reminder automation enabled - runs daily at 7 PM IST (evening before each automatic_suggestions start day)');
    }

    public stopAutomation(): void {
        if (!this.isRunning) {
            logger.warn('Video selection reminder automation service is not running');
            return;
        }
        if (this.cronTask) {
            this.cronTask.stop();
            this.cronTask = null;
        }
        this.isRunning = false;
        logger.info('Video selection reminder automation service stopped');
    }

    /** Public so it can be triggered manually for testing. */
    public async checkAndSend(): Promise<void> {
        try {
            if (!(await isAutomationEnabled('video_selection_reminders'))) {
                logger.info('Video selection reminders automation is disabled — skipping this run.');
                return;
            }

            const now = new Date();
            const todayKey = `${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()}`;
            if (this.sentTodayDate !== todayKey) {
                this.sentToday.clear();
                this.sentTodayDate = todayKey;
            }

            // The reminder fires the evening before the start day, so we target
            // sections whose start day is TOMORROW.
            const tomorrow = new Date(now);
            tomorrow.setDate(now.getDate() + 1);
            const targetDay = DAYS_OF_WEEK[tomorrow.getDay()];

            const sections = await CurriculumSection.find({
                automation: true,
                automation_type: 'automatic_suggestions',
                automation_period: 'days',
                automation_start_day: targetDay,
            }).select('_id name curriculum_id').lean();

            if (sections.length === 0) {
                logger.info(`Video selection reminder: no automatic_suggestions sections start tomorrow (${targetDay}).`);
                return;
            }

            // section -> curriculum -> course. Resolve the unique set of course ids.
            const curriculumIds = [...new Set(sections.map((s: any) => s.curriculum_id?.toString()).filter(Boolean))];
            const curriculums = await Curriculum.find({ _id: { $in: curriculumIds } }).select('_id course_id').lean();
            const courseIds = [...new Set(curriculums.map((c: any) => c.course_id?.toString()).filter(Boolean))];

            logger.info(`Video selection reminder: start day '${targetDay}' tomorrow → ${sections.length} section(s), ${courseIds.length} course(s).`);

            for (const courseId of courseIds) {
                try {
                    const enrollments = await Enrollment.find({
                        course_id: courseId,
                        status: { $ne: 'inactive' },
                    })
                        .populate('student_id', 'first_name phone')
                        .lean();

                    for (const enrollment of enrollments as any[]) {
                        try {
                            // Only students whose access is still valid can select a video.
                            if (isEnrollmentExpired(enrollment)) continue;

                            const student = enrollment.student_id;
                            const phone = student?.phone;
                            if (!phone) continue;

                            const key = `${student._id}:${courseId}:${todayKey}`;
                            if (this.sentToday.has(key)) continue; // one reminder per student/course/day

                            const name = (student.first_name || '').trim() || 'there';
                            this.sentToday.add(key); // mark before send; un-mark on failure to allow retry

                            sendMsg91WaTemplate(phone, env.msg91WaVideoSelectionTemplate, {
                                bodyValues: [name],
                                buttonValue: courseId,
                            })
                                .then(result => {
                                    if (result.success) {
                                        logger.info(`Video selection reminder sent to ${phone} (course ${courseId})`);
                                    } else {
                                        this.sentToday.delete(key);
                                        logger.error(`Video selection reminder FAILED for ${phone}: ${result.message}`);
                                    }
                                })
                                .catch(error => {
                                    this.sentToday.delete(key);
                                    logger.error(`Video selection reminder error for ${phone}: ${error}`);
                                });
                        } catch (error: any) {
                            logger.error(`Error processing video reminder for enrollment ${enrollment?._id}: ${error.message}`);
                        }
                    }
                } catch (error: any) {
                    logger.error(`Error loading enrollments for course ${courseId}: ${error.message}`);
                }
            }
        } catch (error: any) {
            logger.error(`Error in video selection reminder checkAndSend: ${error.message}`);
        }
    }
}

export default VideoSelectionReminderAutomationService;
