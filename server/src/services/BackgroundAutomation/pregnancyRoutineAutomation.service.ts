import 'dotenv/config';
import cron from 'node-cron';
import { env } from '@/config/configurations';
import Profile from '@/models/Profile/profile.model';
import Enrollment from '@/models/EnrollmentAndStudentManagement/enrollments.model';
import { isEnrollmentExpired } from '@/utils/enrollmentExpiration';
import { sendMsg91WaTemplate } from '@/services/Msg91/sendMsg91Otp.service';
import logger from '@/utils/logger';
import { isAutomationEnabled } from '@/services/AutomationControl/automationControl.service';

/**
 * Sends the progressive squats routine to pregnant students at fixed
 * milestones before their Estimated Due Date (EDD = profile.due_date).
 *
 * Eligibility: role=student, pregnancy_stage="Pregnant", verified, has a
 * due_date and phone, AND has at least one active (non-expired, non-inactive)
 * course enrollment — registered-but-never-enrolled users are excluded.
 *
 * Milestones fire at exactly EDD − N weeks for N in [14,12,10,8,6,4,2].
 * Exact-day matching means late signups only get the milestones still ahead
 * (a passed milestone day never recurs).
 *
 * Delivered via MSG91 using MSG91_WA_ROUTINE_TEMPLATE:
 *   {{1}} = student first name, {{2}} = the milestone routine line.
 */

export const ROUTINE_MILESTONES = [14, 12, 10, 8, 6, 4, 2] as const;

export const ROUTINE_LINES: Record<number, string> = {
    14: "Yeyy, now you will do 3 sets of squats, 20 counts each (bending at 60%).",
    12: "Yeyy, now you will increase to 3.5 sets of squats, 20 counts each (bending at 70%).",
    10: "Yeyy, now you will increase to 4 sets of squats, 20 counts each (bending at 80%).",
    8: "Yeyy, now you will increase to 4.5 sets of squats, 20 counts each (bending at 90%).",
    6: "Yeyy, now you will do 4 sets of full squats + 1 set of full squats with pauses, 19 counts each + 1 Malasan at the end of each set (100% bending).",
    4: "Yeyy, now you will do 2 sets of full squats + 3 sets of full squats with pauses, 19 counts each + 1 Malasan at the end of each set (100% bending).",
    2: "Yeyy, now you will do 5 sets of full squats with pauses, 19 counts each + 1 Malasan at the end of each set (100% bending)."
};

export class PregnancyRoutineAutomationService {
    private static instance: PregnancyRoutineAutomationService;
    private isRunning = false;
    private cronTask: ReturnType<typeof cron.schedule> | null = null;
    // Guards against double-send within the same day (manual trigger / double run).
    private sentToday: Set<string> = new Set();
    private sentTodayDate = '';

    private constructor() {}

    public static getInstance(): PregnancyRoutineAutomationService {
        if (!PregnancyRoutineAutomationService.instance) {
            PregnancyRoutineAutomationService.instance = new PregnancyRoutineAutomationService();
        }
        return PregnancyRoutineAutomationService.instance;
    }

    public startAutomation(): void {
        if (this.isRunning) {
            logger.warn('Pregnancy routine automation service is already running');
            return;
        }

        // Once daily at 9:00 AM IST.
        this.cronTask = cron.schedule('0 9 * * *', async () => {
            logger.info('Running daily pregnancy routine check...');
            await this.checkAndSendRoutines();
        }, { timezone: 'Asia/Kolkata' });

        this.isRunning = true;
        logger.info('Pregnancy routine automation enabled - runs daily at 9 AM IST');
    }

    public stopAutomation(): void {
        if (!this.isRunning) {
            logger.warn('Pregnancy routine automation service is not running');
            return;
        }
        if (this.cronTask) {
            this.cronTask.stop();
            this.cronTask = null;
        }
        this.isRunning = false;
        logger.info('Pregnancy routine automation service stopped');
    }

    /** Public so it can be triggered manually for testing. */
    public async checkAndSendRoutines(): Promise<void> {
        try {
            if (!(await isAutomationEnabled('pregnancy_routine'))) {
                logger.info('Pregnancy routine automation is disabled — skipping this run.');
                return;
            }
            const now = new Date();
            const todayKey = `${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()}`;
            if (this.sentTodayDate !== todayKey) {
                this.sentToday.clear();
                this.sentTodayDate = todayKey;
            }
            const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();

            // Eligible pregnant students (verified, with due date + phone).
            const students = await Profile.find({
                role: 'student',
                pregnancy_stage: 'Pregnant',
                verified: true,
                due_date: { $ne: null },
                phone: { $nin: [null, ''] }
            }).select('first_name phone due_date').lean();

            if (students.length === 0) {
                logger.info('Pregnancy routine check: no eligible pregnant students');
                return;
            }

            // Keep only students with at least one ACTIVE (non-expired, non-inactive) enrollment.
            const studentIds = students.map((s: any) => s._id);
            const enrollments = await Enrollment.find({
                student_id: { $in: studentIds }
            }).select('student_id expire_date status').lean();

            const enrolledActive = new Set(
                (enrollments as any[])
                    .filter(e => !isEnrollmentExpired(e) && e.status !== 'inactive')
                    .map(e => e.student_id.toString())
            );

            const eligible = (students as any[]).filter(s => enrolledActive.has(s._id.toString()));
            logger.info(`Pregnancy routine check: ${eligible.length} enrolled pregnant student(s) with a due date (of ${students.length} pregnant)`);

            for (const student of eligible) {
                try {
                    const due = new Date(student.due_date);
                    if (isNaN(due.getTime())) continue;

                    for (const weeks of ROUTINE_MILESTONES) {
                        // milestone date = EDD - (weeks * 7) days, normalized to local midnight
                        const milestone = new Date(due);
                        milestone.setHours(0, 0, 0, 0);
                        milestone.setDate(milestone.getDate() - weeks * 7);

                        if (milestone.getTime() !== today) continue;

                        const key = `${student._id}:${weeks}:${todayKey}`;
                        if (this.sentToday.has(key)) continue;

                        const name = (student.first_name || '').trim() || 'there';
                        const routineLine = ROUTINE_LINES[weeks];

                        logger.info(`Pregnancy routine (EDD-${weeks}wk) for ${name} (${student.phone})`);
                        this.sentToday.add(key); // mark before send; un-mark on failure to allow retry next day

                        sendMsg91WaTemplate(student.phone, env.msg91WaRoutineTemplate, {
                            bodyValues: [name, routineLine]
                        })
                            .then(result => {
                                if (result.success) {
                                    logger.info(`Pregnancy routine EDD-${weeks}wk sent to ${student.phone}`);
                                } else {
                                    this.sentToday.delete(key);
                                    logger.error(`Pregnancy routine EDD-${weeks}wk FAILED for ${student.phone}: ${result.message}`);
                                }
                            })
                            .catch(error => {
                                this.sentToday.delete(key);
                                logger.error(`Pregnancy routine EDD-${weeks}wk error for ${student.phone}: ${error}`);
                            });

                        // Only one milestone can match a given day; stop scanning this student.
                        break;
                    }
                } catch (error: any) {
                    logger.error(`Error processing routine for student ${student?._id}: ${error.message}`);
                }
            }
        } catch (error: any) {
            logger.error(`Error in checkAndSendRoutines: ${error.message}`);
        }
    }
}

export default PregnancyRoutineAutomationService;
