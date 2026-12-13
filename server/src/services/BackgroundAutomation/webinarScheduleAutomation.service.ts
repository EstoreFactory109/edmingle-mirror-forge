import 'dotenv/config';
import cron from 'node-cron';
import CurriculumSection from '@/models/Curriculum/curriculum_sections.model';
import CurriculumMaterial from '@/models/Curriculum/curriculum_materials.model';
import Curriculum from '@/models/Curriculum/curriculum.model';
import Enrollment from '@/models/EnrollmentAndStudentManagement/enrollments.model';
import Batch from '@/models/Courses/batches.model';
import BatchSchedule from '@/models/Courses/batch_schedules';
import '@/models/Profile/profile.model';
import { isEnrollmentExpired } from '@/utils/enrollmentExpiration';
import { getISTDateNumber, getISTMinutesOfDay, isDayScheduleActive } from '@/utils/istDateUtils';
import SendWebinarReminderService, { type WebinarLinkMode } from '@/services/Whatsapp/sendWebinarReminder.service';
import logger from '@/utils/logger';
import { isAutomationEnabled } from '@/services/AutomationControl/automationControl.service';
import Course from '@/models/Courses/course.model';
import { classStartFrom, formatClassTime, withClassLinkContext } from '@/services/Msg91/sendContext';

/**
 * Webinar links over WhatsApp for `webinar_schedules_for_students` sections.
 *
 * The sibling of video_schedules_for_trainers: same "date or weekday" scheduling
 * idea, different delivery. Where a video schedule REVEALS a video in the
 * dashboard on its scheduled day, a webinar schedule SENDS the material's webinar
 * link to the course's enrolled students over WhatsApp on that day. The materials
 * themselves are never shown to students (see displayFilter.ts).
 *
 * Configuration lives on each material, in fields owned exclusively by this
 * feature — `webinar_link`, `webinar_link_mode`, `webinar_schedule_type`,
 * `webinar_schedule_date`, `webinar_schedule_days`. Nothing here reads or writes
 * `automate` / `schedule_*`, so the video automation is entirely unaffected.
 *
 * Delivery reuses SendWebinarReminderService — the same MSG91 templates the batch
 * schedules use for webinar links (`webinar_remainder` / `multiple_webinar_links`,
 * "Join Now" URL button). No new template and no new env var.
 *
 * Runs every 15 minutes rather than once a day: a single daily tick has no
 * catch-up, so a worker restart or leader-lock handover at that exact minute
 * would lose the day's sends permanently. Per-material, per-student persisted
 * dedup makes every tick idempotent, so frequent ticks are free.
 *
 * KNOWN LIMITATIONS
 * - All cohorts of a course get the same link on the same day. Curriculum is
 *   course-level and Enrollment carries no batch reference, so per-cohort links
 *   cannot be expressed here — that needs separate courses. This is the main
 *   difference from batchReminderAutomation, which IS roster-driven.
 * - A link not under its mode's approved button base falls back to the live-class
 *   template with the link inline in the body (see sendWebinarReminder.service).
 *   Saving such a link logs a warning; `pnpm diag:webinar-links` lists them.
 * - Two materials in one section scheduled on the same weekday send two separate
 *   messages that day. Warned about, not merged.
 * - A full-day worker outage loses a one-off date send. Deliberate: there is no
 *   grace window, because sending a stale webinar link is worse than not sending.
 */

/** IST hour at which a due webinar link goes out. */
const DEFAULT_SEND_HOUR_IST = 7;

type WebinarRecipient = { studentId: string; phone: string; name: string };
type BatchTimedRecipientGroup = { batchTitle: string; startTime: string; endTime: string; recipients: WebinarRecipient[] };

/**
 * Whether a material's webinar schedule falls on `now`'s IST calendar day.
 *
 * Deliberately NOT `isScheduleDateActive` — that is the 48-hour DISPLAY window
 * used for dashboard visibility, and reusing it here would send the same link
 * again on the following day. A send is a point event; visibility is a range.
 *
 * Exported for unit testing without the cron.
 */
export const isWebinarMaterialDueToday = (material: any, now: Date = new Date()): boolean => {
    const link = (material?.webinar_link || '').trim();
    if (!link) return false; // No link = nothing to send (the type-switch safety net)

    if (material?.webinar_schedule_type === 'day') {
        return isDayScheduleActive(material.webinar_schedule_days, now);
    }

    if (!material?.webinar_schedule_date) return false;
    const scheduled = new Date(material.webinar_schedule_date);
    if (isNaN(scheduled.getTime())) return false;
    return getISTDateNumber(scheduled) === getISTDateNumber(now);
};

/** Whether the configured IST send time has arrived. Exported for unit testing. */
export const isWebinarSendTimeReached = (now: Date = new Date()): boolean => {
    return getISTMinutesOfDay(now) >= DEFAULT_SEND_HOUR_IST * 60;
};

/**
 * Student ids still awaiting today's send for a material.
 *
 * `webinar_sent_student_ids` only counts when `webinar_sent_date` is today, so
 * the list resets itself at IST midnight without a cleanup job.
 *
 * Exported for unit testing.
 */
export const pendingStudentIdsForToday = (
    material: any,
    candidateStudentIds: string[],
    todayIst: number
): string[] => {
    const alreadySent = material?.webinar_sent_date === todayIst
        ? new Set((material.webinar_sent_student_ids || []).map((id: any) => id.toString()))
        : new Set<string>();
    return candidateStudentIds.filter((id) => !alreadySent.has(id));
};

export const reminderOffsetForBatchTime = (startTime: string, now: Date = new Date()): 30 | 15 | null => {
    if (!/^([01]?\d|2[0-3]):[0-5]\d$/.test(startTime || '')) return null;
    const [hours, minutes] = startTime.split(':').map(Number);
    const scheduleMinutes = hours * 60 + minutes;
    const minutesUntil = scheduleMinutes - getISTMinutesOfDay(now);
    if (minutesUntil > 15 && minutesUntil <= 30) return 30;
    if (minutesUntil > 0 && minutesUntil <= 15) return 15;
    return null;
};

export class WebinarScheduleAutomationService {
    private static instance: WebinarScheduleAutomationService;
    private isRunning = false;
    private cronTask: ReturnType<typeof cron.schedule> | null = null;

    private constructor() {}

    public static getInstance(): WebinarScheduleAutomationService {
        if (!WebinarScheduleAutomationService.instance) {
            WebinarScheduleAutomationService.instance = new WebinarScheduleAutomationService();
        }
        return WebinarScheduleAutomationService.instance;
    }

    public startAutomation(): void {
        if (this.isRunning) {
            logger.warn('Webinar schedule automation service is already running');
            return;
        }
        // Every 15 minutes; the persisted per-student dedup makes ticks idempotent.
        this.cronTask = cron.schedule('*/15 * * * *', async () => {
            await this.checkAndSend();
        }, { timezone: 'Asia/Kolkata' });

        this.isRunning = true;
        logger.info(`Webinar schedule automation enabled - checks every 15 minutes, sends from ${DEFAULT_SEND_HOUR_IST}:00 IST on each scheduled date/weekday`);
    }

    public stopAutomation(): void {
        if (!this.isRunning) {
            logger.warn('Webinar schedule automation service is not running');
            return;
        }
        if (this.cronTask) {
            this.cronTask.stop();
            this.cronTask = null;
        }
        this.isRunning = false;
        logger.info('Webinar schedule automation service stopped');
    }

    /** Public so it can be triggered manually for testing. */
    public async checkAndSend(): Promise<void> {
        try {
            if (!(await isAutomationEnabled('webinar_link_schedules'))) {
                logger.info('Webinar link schedules automation is disabled — skipping this run.');
                return;
            }

            const now = new Date();
            const todayIst = getISTDateNumber(now);

            const sections = await CurriculumSection.find({
                automation: true,
                automation_type: 'webinar_schedules_for_students',
            }).select('_id name curriculum_id').lean();

            if (sections.length === 0) {
                return;
            }

            // section -> curriculum -> course. Keep the mapping per section rather
            // than collapsing to a unique course set: each MATERIAL is dedup'd
            // individually, so we need to know which course each one belongs to.
            const curriculumIds = [...new Set(sections.map((s: any) => s.curriculum_id?.toString()).filter(Boolean))];
            const curriculums = await Curriculum.find({ _id: { $in: curriculumIds } }).select('_id course_id').lean();
            const courseIdByCurriculum = new Map<string, string>();
            for (const curriculum of curriculums as any[]) {
                if (curriculum.course_id) {
                    courseIdByCurriculum.set(curriculum._id.toString(), curriculum.course_id.toString());
                }
            }

            const courseIdBySection = new Map<string, string>();
            for (const section of sections as any[]) {
                const courseId = courseIdByCurriculum.get(section.curriculum_id?.toString());
                if (courseId) courseIdBySection.set(section._id.toString(), courseId);
            }

            const sectionIds = (sections as any[]).map((s) => s._id);
            const materials = await CurriculumMaterial.find({
                section_id: { $in: sectionIds },
            }).lean();

            // Recipients are per course, and several materials can share one course.
            const recipientCache = new Map<string, WebinarRecipient[]>();
            const courseTitles = new Map<string, string>();
            const courseTitle = async (courseId: string): Promise<string> => {
                if (!courseTitles.has(courseId)) {
                    const course: any = await Course.findById(courseId).select('title').lean();
                    courseTitles.set(courseId, course?.title || 'Course');
                }
                return courseTitles.get(courseId)!;
            };
            const batchTimedRecipientCache = new Map<string, BatchTimedRecipientGroup[]>();

            for (const material of materials as any[]) {
                try {
                    const sectionId = material.section_id?.toString();
                    const courseId = sectionId ? courseIdBySection.get(sectionId) : undefined;
                    if (!courseId) {
                        logger.warn(`Webinar schedule: material ${material._id} has no resolvable course — skipping`);
                        continue;
                    }

                    const hasLink = Boolean((material.webinar_link || '').trim());
                    const looksScheduled = material.webinar_schedule_type === 'day'
                        ? isDayScheduleActive(material.webinar_schedule_days, now)
                        : Boolean(material.webinar_schedule_date);

                    if (!hasLink) {
                        // Most likely a leftover from a section switched between
                        // automation types. Never guess at another URL field.
                        if (looksScheduled) {
                            logger.warn(`Webinar schedule: material ${material._id} ("${material.title}") is scheduled but has no webinar_link — skipping`);
                        }
                        continue;
                    }

                    if (!isWebinarMaterialDueToday(material, now)) continue;

                    if (material.webinar_schedule_type === 'date') {
                        let groups = batchTimedRecipientCache.get(courseId);
                        if (!groups) {
                            groups = await this.getBatchTimedActiveStudents(courseId, now);
                            batchTimedRecipientCache.set(courseId, groups);
                        }
                        if (groups.length === 0) {
                            logger.info(`Webinar schedule: no active batch-rostered students for course ${courseId} — nothing to send for material ${material._id}`);
                            continue;
                        }
                        await this.sendDatewiseMaterialByBatchTime(material, groups, todayIst, now, await courseTitle(courseId));
                        continue;
                    }

                    if (!isWebinarSendTimeReached(now)) {
                        continue; // Too early in the IST day; a later tick will handle it.
                    }

                    let recipients = recipientCache.get(courseId);
                    if (!recipients) {
                        recipients = await this.getActiveStudents(courseId);
                        recipientCache.set(courseId, recipients);
                    }

                    if (recipients.length === 0) {
                        logger.info(`Webinar schedule: no active students for course ${courseId} — nothing to send for material ${material._id}`);
                        continue;
                    }

                    const pendingIds = pendingStudentIdsForToday(
                        material,
                        recipients.map((r) => r.studentId),
                        todayIst
                    );
                    if (pendingIds.length === 0) continue; // Everyone already got it today.

                    const pendingSet = new Set(pendingIds);
                    const pending = recipients.filter((r) => pendingSet.has(r.studentId));
                    const phones = pending.map((r) => r.phone);
                    const mode: WebinarLinkMode = material.webinar_link_mode === 'multiple' ? 'multiple' : 'single';

                    logger.info(`Webinar schedule: sending "${material.title}" link to ${phones.length} student(s) for course ${courseId}`);

                    // Awaited on purpose (unlike the fire-and-forget sends elsewhere):
                    // the per-phone results decide which students get recorded as
                    // sent, so that a partial failure retries only the failures.
                    // A weekday webinar has no single class time: every slot that
                    // day uses this link, so support is told "today, any slot".
                    const result = await withClassLinkContext({
                        course: await courseTitle(courseId),
                        batch: material.title || null,
                        classTime: `${formatClassTime(now).split(',')[0]} (webinar - any slot today)`,
                        classStartAt: null,
                        link: material.webinar_link.trim(),
                        recipients: pending
                    }, () => SendWebinarReminderService.sendBulkReminders(
                        phones,
                        material.webinar_link.trim(),
                        mode
                    ));

                    const studentIdByPhone = new Map(pending.map((r) => [r.phone, r.studentId]));
                    const sentStudentIds = (Array.isArray(result.data) ? result.data : [])
                        .filter((entry: any) => entry?.success)
                        .map((entry: any) => studentIdByPhone.get(entry.phoneNumber))
                        .filter(Boolean);

                    if (sentStudentIds.length === 0) {
                        logger.error(`Webinar schedule: every send failed for material ${material._id} — will retry next tick`);
                        continue;
                    }

                    // Append when the stamp is already today; otherwise replace the
                    // roster, since a stamp from an earlier day means today's list
                    // starts fresh (this is what makes the field self-resetting).
                    const sendStateUpdate = material.webinar_sent_date === todayIst
                        ? {
                            $set: { webinar_sent_date: todayIst },
                            $addToSet: { webinar_sent_student_ids: { $each: sentStudentIds } }
                        }
                        : {
                            $set: { webinar_sent_date: todayIst, webinar_sent_student_ids: sentStudentIds }
                        };
                    await CurriculumMaterial.updateOne({ _id: material._id }, sendStateUpdate);

                    logger.info(`Webinar schedule: recorded ${sentStudentIds.length} successful send(s) for material ${material._id}`);
                } catch (error: any) {
                    logger.error(`Error processing webinar schedule for material ${material?._id}: ${error.message}`);
                }
            }
        } catch (error: any) {
            logger.error(`Error in webinar schedule checkAndSend: ${error.message}`);
        }
    }

    /**
     * Students with active, non-expired access to a course, deduped by student and
     * by phone. A student can hold more than one enrollment on the same course
     * (renewals), and two students can share a phone number — either would
     * otherwise produce duplicate WhatsApp messages.
     */
    private async getActiveStudents(courseId: string): Promise<WebinarRecipient[]> {
        try {
            const enrollments = await Enrollment.find({
                course_id: courseId,
                status: { $ne: 'inactive' },
            })
                .populate('student_id', 'first_name last_name phone')
                .lean();

            const seenStudentIds = new Set<string>();
            const seenPhones = new Set<string>();
            const recipients: WebinarRecipient[] = [];

            for (const enrollment of enrollments as any[]) {
                if (isEnrollmentExpired(enrollment)) continue;

                const student = enrollment.student_id;
                const studentId = student?._id?.toString();
                const phone = student?.phone ? student.phone.toString().trim() : '';
                if (!studentId || !phone) continue;
                if (seenStudentIds.has(studentId) || seenPhones.has(phone)) continue;

                seenStudentIds.add(studentId);
                seenPhones.add(phone);
                recipients.push({ studentId, phone, name: `${student.first_name || ''} ${student.last_name || ''}`.trim() });
            }

            return recipients;
        } catch (error: any) {
            logger.error(`Error loading active students for course ${courseId}: ${error.message}`);
            return [];
        }
    }

    private async getBatchTimedActiveStudents(courseId: string, now: Date): Promise<BatchTimedRecipientGroup[]> {
        try {
            const batches = await Batch.find({ course_id: courseId })
                .select('_id title start_date end_date students')
                .populate('students', 'first_name last_name phone contact_number')
                .lean();
            if (!batches || batches.length === 0) return [];

            const activeBatches = (batches as any[]).filter((batch) => this.isBatchActiveToday(batch, now));
            if (activeBatches.length === 0) return [];

            const batchIds = activeBatches.map((b) => b._id);
            const schedules = await BatchSchedule.find({ batch_id: { $in: batchIds } })
                .select('batch_id start_time end_time')
                .lean();
            const scheduleByBatch = new Map<string, any>();
            for (const schedule of schedules as any[]) {
                const key = schedule.batch_id?.toString();
                if (key && !scheduleByBatch.has(key)) scheduleByBatch.set(key, schedule);
            }

            const studentIds = [...new Set(activeBatches.flatMap((batch: any) =>
                (batch.students || []).map((student: any) => student?._id).filter(Boolean)
            ))];
            if (studentIds.length === 0) return [];

            const enrollments = await Enrollment.find({
                student_id: { $in: studentIds },
                course_id: courseId,
                status: { $ne: 'inactive' }
            }).select('student_id expire_date status').lean();
            const activeStudentIds = new Set(
                (enrollments as any[])
                    .filter(e => !isEnrollmentExpired(e))
                    .map(e => e.student_id.toString())
            );

            const seenStudents = new Set<string>();
            const seenPhones = new Set<string>();
            const groups: BatchTimedRecipientGroup[] = [];

            for (const batch of activeBatches as any[]) {
                const schedule = scheduleByBatch.get(batch._id.toString());
                if (!schedule?.start_time || !schedule?.end_time) continue;

                const recipients: WebinarRecipient[] = [];
                for (const student of batch.students || []) {
                    const studentId = student?._id?.toString();
                    const phone = student?.phone || student?.contact_number;
                    if (!studentId || !phone) continue;
                    if (!activeStudentIds.has(studentId)) continue;
                    const phoneKey = phone.toString().trim();
                    if (!phoneKey || seenStudents.has(studentId) || seenPhones.has(phoneKey)) continue;
                    seenStudents.add(studentId);
                    seenPhones.add(phoneKey);
                    recipients.push({
                        studentId,
                        phone: phoneKey,
                        name: `${student.first_name || ''} ${student.last_name || ''}`.trim()
                    });
                }

                if (recipients.length > 0) {
                    groups.push({
                        batchTitle: batch.title,
                        startTime: schedule.start_time,
                        endTime: schedule.end_time,
                        recipients
                    });
                }
            }

            return groups;
        } catch (error: any) {
            logger.error(`Error loading batch-timed webinar recipients for course ${courseId}: ${error.message}`);
            return [];
        }
    }

    private async sendDatewiseMaterialByBatchTime(material: any, groups: BatchTimedRecipientGroup[], todayIst: number, now: Date, courseTitle = 'Course'): Promise<void> {
        const mode: WebinarLinkMode = material.webinar_link_mode === 'multiple' ? 'multiple' : 'single';
        const alreadySent = material.webinar_sent_date === todayIst
            ? new Set((material.webinar_sent_keys || []).map((key: any) => String(key)))
            : new Set<string>();

        for (const group of groups) {
            const offset = reminderOffsetForBatchTime(group.startTime, now);
            if (offset === null) continue;

            const pending = group.recipients.filter((recipient) => !alreadySent.has(`${todayIst}:${recipient.studentId}:${offset}`));
            if (pending.length === 0) continue;

            logger.info(`Webinar schedule: sending "${material.title}" ${offset}-min link to ${pending.length} student(s) in ${group.batchTitle}`);
            const [hours, minutes] = group.startTime.split(':').map(Number);
            const classStartAt = classStartFrom(now, hours * 60 + minutes - getISTMinutesOfDay(now));
            const result = await withClassLinkContext({
                course: courseTitle,
                batch: group.batchTitle || null,
                classTime: formatClassTime(classStartAt),
                classStartAt,
                link: material.webinar_link.trim(),
                recipients: pending
            }, () => SendWebinarReminderService.sendBulkReminders(
                pending.map((recipient) => recipient.phone),
                material.webinar_link.trim(),
                mode
            ));

            const studentIdByPhone = new Map(pending.map((recipient) => [recipient.phone, recipient.studentId]));
            const sentKeys = (Array.isArray(result.data) ? result.data : [])
                .filter((entry: any) => entry?.success)
                .map((entry: any) => studentIdByPhone.get(entry.phoneNumber))
                .filter((studentId): studentId is string => Boolean(studentId))
                .map((studentId: string) => `${todayIst}:${studentId}:${offset}`);

            if (sentKeys.length === 0) {
                logger.error(`Webinar schedule: every ${offset}-min send failed for material ${material._id} / ${group.batchTitle} — will retry next tick`);
                continue;
            }

            const update = material.webinar_sent_date === todayIst
                ? {
                    $set: { webinar_sent_date: todayIst },
                    $addToSet: { webinar_sent_keys: { $each: sentKeys } }
                }
                : {
                    $set: { webinar_sent_date: todayIst, webinar_sent_keys: sentKeys, webinar_sent_student_ids: [] }
                };
            await CurriculumMaterial.updateOne({ _id: material._id }, update);
            material.webinar_sent_date = todayIst;
            material.webinar_sent_keys = [...new Set([...(material.webinar_sent_keys || []), ...sentKeys])];
            for (const key of sentKeys) alreadySent.add(key);

            logger.info(`Webinar schedule: recorded ${sentKeys.length} ${offset}-min batch-timed send(s) for material ${material._id}`);
        }
    }

    private isBatchActiveToday(batch: any, now: Date): boolean {
        const todayNumber = getISTDateNumber(now);
        const startNumber = batch.start_date ? getISTDateNumber(new Date(batch.start_date)) : null;
        const endNumber = batch.end_date ? getISTDateNumber(new Date(batch.end_date)) : null;
        if (!startNumber || !endNumber) return false;
        return todayNumber >= startNumber && todayNumber <= endNumber;
    }
}

export default WebinarScheduleAutomationService;
