import cron from 'node-cron';
import ExtraClass from '@/models/Courses/extraClass.model';
import Profile from '@/models/Profile/profile.model';
import Batch from '@/models/Courses/batches.model';
import Enrollment from '@/models/EnrollmentAndStudentManagement/enrollments.model';
import extraClassRepository from '@/repository/extraClass/extraClass.repository';
import { computeTimingsForDate, startOfDay } from '@/utils/extraClassRecurrence';
import { isEnrollmentExpired } from '@/utils/enrollmentExpiration';
import { IExtraClass } from '@/Types/Models.Types';
import logger from '@/utils/logger';

/**
 * Materializes permanent (recurring) extra-class TEMPLATES into concrete, dated
 * OCCURRENCE documents. Those occurrences are ordinary extra classes (linked to the
 * template via parent_extra_class_id) and therefore ride the EXISTING extra-class
 * automation unchanged — Zoom meeting creation, reminders, recording fetch, and the
 * 3-day deletion all key on `date`, which templates (undated) never match.
 *
 * Runs daily just after IST midnight and also synchronously whenever a template is
 * created or edited, so same-day/near-term occurrences appear immediately.
 *
 * Date math uses local Date fields — consistent with the rest of the extra-class
 * automation, which assumes an IST host (only the delete-expired cron pins the tz).
 */

// How far ahead to materialize occurrences. Wide enough that MONTHLY_* templates
// (first chosen weekday of each month) always have a visible upcoming occurrence.
const LOOKAHEAD_DAYS = 45;

export class ExtraClassOccurrenceGeneratorService {
    private static instance: ExtraClassOccurrenceGeneratorService;
    private isRunning = false;
    private cronTask: ReturnType<typeof cron.schedule> | null = null;
    private reconcileTask: ReturnType<typeof cron.schedule> | null = null;

    private constructor() {}

    public static getInstance(): ExtraClassOccurrenceGeneratorService {
        if (!ExtraClassOccurrenceGeneratorService.instance) {
            ExtraClassOccurrenceGeneratorService.instance = new ExtraClassOccurrenceGeneratorService();
        }
        return ExtraClassOccurrenceGeneratorService.instance;
    }

    public startAutomation(): void {
        if (this.isRunning) {
            logger.warn('Extra class occurrence generator is already running');
            return;
        }
        // 00:05 IST daily — materialize the day's (and look-ahead window's) occurrences.
        this.cronTask = cron.schedule('5 0 * * *', async () => {
            logger.info('Running daily extra-class occurrence generation...');
            await this.generateAll();
        }, { timezone: 'Asia/Kolkata' });

        // Weekly membership reconcile (Sunday 00:30 IST) — a low-frequency backstop that
        // re-resolves dynamic rosters, correcting removals and any event that was missed
        // (e.g. a write while the process was down). Real-time adds come from event hooks.
        this.reconcileTask = cron.schedule('30 0 * * 0', async () => {
            logger.info('Running weekly permanent-class membership reconcile...');
            await this.reconcileAllMembership();
        }, { timezone: 'Asia/Kolkata' });

        this.isRunning = true;
        logger.info('Extra class occurrence generator enabled - materialize 00:05 IST daily, reconcile Sun 00:30 IST');
    }

    public stopAutomation(): void {
        if (this.cronTask) {
            this.cronTask.stop();
            this.cronTask = null;
        }
        if (this.reconcileTask) {
            this.reconcileTask.stop();
            this.reconcileTask = null;
        }
        this.isRunning = false;
        logger.info('Extra class occurrence generator stopped');
    }

    /**
     * Backstop: re-resolve every dynamic template's current roster and overwrite its future
     * occurrences (and template snapshot). Corrects removals and any missed event-hook update.
     */
    public async reconcileAllMembership(): Promise<void> {
        try {
            const templates = await ExtraClass.find({
                class_type: 'permanent',
                parent_extra_class_id: null,
                student_selection_mode: { $in: ['all', 'batch', 'course'] },
            });
            const today = startOfDay(new Date());
            for (const template of templates) {
                try {
                    const studentIds = await this.resolveStudentIds(template as unknown as IExtraClass);
                    await ExtraClass.updateMany({ _id: template._id }, { $set: { student_id: studentIds } });
                    await ExtraClass.updateMany(
                        { parent_extra_class_id: template._id, date: { $gte: today } },
                        { $set: { student_id: studentIds } }
                    );
                } catch (err: any) {
                    logger.error(`Membership reconcile failed for template ${template._id}: ${err.message}`);
                }
            }
            logger.info(`Membership reconcile complete for ${templates.length} dynamic template(s)`);
        } catch (error: any) {
            logger.error(`Error in reconcileAllMembership: ${error.message}`);
        }
    }

    /** Generate occurrences for every permanent template. */
    public async generateAll(): Promise<void> {
        try {
            const templates = await ExtraClass.find({
                class_type: 'permanent',
                parent_extra_class_id: null,
            });
            logger.info(`Occurrence generator: ${templates.length} permanent template(s) to materialize`);
            for (const template of templates) {
                await this.generateForTemplate(template as unknown as IExtraClass);
            }
        } catch (error: any) {
            logger.error(`Error in extra-class occurrence generateAll: ${error.message}`);
        }
    }

    /**
     * Materialize occurrences for a single template over the look-ahead window.
     * Idempotent: existing occurrences (by parent + date + start_time) are skipped.
     * Occurrences are created SEQUENTIALLY so that two timings on the same day pick
     * distinct Zoom host emails (the conflict check re-queries the DB).
     */
    public async generateForTemplate(template: IExtraClass): Promise<void> {
        try {
            if (!template?.recurrence) return;

            // Dynamic modes (all/batch/course) resolve the current members so newly-materialized
            // occurrences start with the right roster. Ongoing membership changes to ALREADY-
            // materialized occurrences are handled in real time by event hooks (enroll / batch-add
            // / register), not by a daily poll — see permanentClassMembership.service.ts.
            const mode = template.student_selection_mode || 'manual';
            const isDynamic = mode === 'all' || mode === 'batch' || mode === 'course';
            const studentIds = isDynamic
                ? await this.resolveStudentIds(template)
                : (template.student_id as any[]);

            const today = startOfDay(new Date());

            // Keep the template's roster aligned with the resolved members, AND re-sync the
            // template's FUTURE occurrences so students who lost access (expired / marked
            // inactive) are pruned within a day rather than only at the weekly reconcile —
            // otherwise a just-expired student keeps appearing in the roster (inflating the
            // count) and keeps receiving the WhatsApp link until Sunday. Real-time adds still
            // come from the enroll/batch event hooks; this daily pass corrects removals.
            if (isDynamic) {
                await ExtraClass.updateMany({ _id: template._id }, { $set: { student_id: studentIds } });
                await ExtraClass.updateMany(
                    { parent_extra_class_id: template._id, date: { $gte: today } },
                    { $set: { student_id: studentIds } }
                );
            }

            for (let offset = 0; offset <= LOOKAHEAD_DAYS; offset++) {
                const date = new Date(today);
                date.setDate(today.getDate() + offset);

                const timings = computeTimingsForDate(template.recurrence, date);
                if (timings.length === 0) continue;

                for (const timing of timings) {
                    await this.upsertOccurrence(template, date, timing.start_time, timing.end_time, studentIds);
                }
            }
        } catch (error: any) {
            logger.error(`Error generating occurrences for template ${template?._id}: ${error.message}`);
        }
    }

    /**
     * Resolve the current student list for a dynamic template:
     *  - 'all'    → every student in the system (mirrors the admin "All Students" filter)
     *  - 'batch'  → batch members who still have ACTIVE (non-expired) access to the batch's course
     *  - 'course' → everyone with an ACTIVE (non-expired) enrollment in the course(s)
     * Expired-and-not-renewed students are excluded from batch/course. Falls back to the
     * stored snapshot for any other mode.
     */
    private async resolveStudentIds(template: IExtraClass): Promise<any[]> {
        const mode = template.student_selection_mode;
        if (mode === 'all') {
            const students = await Profile.find({ role: 'student' }).select('_id').lean();
            return students.map((s: any) => s._id);
        }
        if (mode === 'course') {
            const courseIds = (template.selection_course_ids || []) as any[];
            if (courseIds.length === 0) return [];
            const ids: any[] = [];
            for (const courseId of courseIds) {
                const activeSet = await this.activeStudentIdsForCourse(courseId);
                ids.push(...activeSet);
            }
            return this.filterToStudents(ids);
        }
        if (mode === 'batch') {
            const batchIds = (template.batch_ids || []) as any[];
            if (batchIds.length === 0) return [];
            const batches = await Batch.find({ _id: { $in: batchIds } }).select('students course_id').lean();
            const activeByCourse = new Map<string, Set<string>>();
            const ids: any[] = [];
            for (const batch of batches as any[]) {
                const courseKey = String(batch.course_id);
                if (!activeByCourse.has(courseKey)) {
                    activeByCourse.set(courseKey, await this.activeStudentIdsForCourse(batch.course_id));
                }
                const activeSet = activeByCourse.get(courseKey)!;
                // Only batch members who still have active (non-expired) access to the course.
                for (const sid of (batch.students || [])) {
                    if (activeSet.has(String(sid))) ids.push(sid);
                }
            }
            return this.filterToStudents(ids);
        }
        return (template.student_id as any[]) || [];
    }

    /** Student ids with an ACTIVE, non-expired enrollment in the course (expired-not-renewed excluded). */
    private async activeStudentIdsForCourse(courseId: any): Promise<Set<string>> {
        const enrollments = await Enrollment.find({
            course_id: courseId,
            status: { $ne: 'inactive' },
        }).select('student_id expire_date').lean();
        const set = new Set<string>();
        for (const e of enrollments as any[]) {
            if (!isEnrollmentExpired(e)) set.add(String(e.student_id));
        }
        return set;
    }

    /** Keep only ids that belong to role:'student' profiles — never message trainers. */
    private async filterToStudents(ids: any[]): Promise<any[]> {
        if (ids.length === 0) return [];
        const students = await Profile.find({ _id: { $in: ids }, role: 'student' }).select('_id').lean();
        return students.map((s: any) => s._id);
    }

    private async upsertOccurrence(
        template: IExtraClass,
        date: Date,
        startTime: string,
        endTime: string,
        studentIds: any[],
    ): Promise<void> {
        // Skip if this occurrence already exists.
        const existing = await ExtraClass.findOne({
            parent_extra_class_id: template._id,
            date,
            start_time: startTime,
        });
        if (existing) return;

        // Assign a Zoom host email using the same conflict logic temporary classes use.
        const emailResp = await extraClassRepository.checkAvailableEmailForTheMeeting(date, startTime, endTime);
        if (!emailResp?.success || !emailResp.data?.availableEmail) {
            logger.warn(`Occurrence generator: no free Zoom email for template ${template._id} on ${date.toISOString().split('T')[0]} ${startTime}-${endTime}; will retry next run`);
            return;
        }

        try {
            await ExtraClass.create({
                class_type: 'permanent',
                parent_extra_class_id: template._id,
                date,
                start_time: startTime,
                end_time: endTime,
                trainer_id: template.trainer_id,
                student_id: studentIds,
                batch_ids: template.batch_ids,
                student_selection_mode: template.student_selection_mode || 'manual',
                selection_course_ids: template.selection_course_ids,
                emailForTheMeeting: emailResp.data.availableEmail,
                // Carry Q&A settings so the 2-day-before reminder can act on the occurrence.
                qa_form_enabled: !!template.qa_form_enabled,
                qa_form_link: template.qa_form_link,
                qa_reminder_sent: false,
                recordings: [],
            } as any);
            logger.info(`Occurrence generator: created occurrence for template ${template._id} on ${date.toISOString().split('T')[0]} ${startTime}-${endTime}`);
        } catch (error: any) {
            // Duplicate key (partial unique index) → another run/tick already created it. Safe to ignore.
            if (error?.code === 11000) return;
            logger.error(`Occurrence generator: failed to create occurrence for template ${template._id}: ${error.message}`);
        }
    }
}

export default ExtraClassOccurrenceGeneratorService;
