import mongoose from 'mongoose';
import ExtraClass from '@/models/Courses/extraClass.model';
import { startOfDay } from '@/utils/extraClassRecurrence';
import logger from '@/utils/logger';

/**
 * Event-driven membership sync for permanent (recurring) extra classes.
 *
 * When a student becomes associated with a course / batch / the platform, they are added
 * to the FUTURE occurrences (and template snapshot) of the matching dynamic permanent
 * classes — in real time, instead of waiting for a poll. All updates use `$addToSet`, so
 * every call is idempotent and safe to fire repeatedly.
 *
 * Models are looked up via the mongoose registry (not imported) so these functions can be
 * called from model `post` hooks without creating circular imports.
 */

// Future, not-yet-past occurrences of the given permanent templates.
const futureOccurrenceFilter = (templateIds: any[]) => ({
    parent_extra_class_id: { $in: templateIds },
    date: { $gte: startOfDay(new Date()) },
});

const permanentTemplateIds = async (extraMatch: Record<string, any>): Promise<any[]> => {
    const templates = await ExtraClass.find({
        class_type: 'permanent',
        parent_extra_class_id: null,
        ...extraMatch,
    }).select('_id').lean();
    return templates.map((t: any) => t._id);
};

const addToTemplatesAndOccurrences = async (templateIds: any[], studentId: any) => {
    if (templateIds.length === 0) return;
    await ExtraClass.updateMany({ _id: { $in: templateIds } }, { $addToSet: { student_id: studentId } });
    await ExtraClass.updateMany(futureOccurrenceFilter(templateIds), { $addToSet: { student_id: studentId } });
};

const removeFromTemplatesAndOccurrences = async (templateIds: any[], studentId: any) => {
    if (templateIds.length === 0) return;
    await ExtraClass.updateMany({ _id: { $in: templateIds } }, { $pull: { student_id: studentId } });
    await ExtraClass.updateMany(futureOccurrenceFilter(templateIds), { $pull: { student_id: studentId } });
};

// Inlined expiry check (mirrors utils/enrollmentExpiration.isEnrollmentExpired). Kept local
// on purpose: that util imports the Enrollment model, and this service is imported BY the
// Enrollment model's hooks — importing it here would create a require cycle.
const isExpired = (e: any): boolean => {
    if (!e || !e.expire_date) return false;
    const ed = new Date(e.expire_date);
    const now = new Date();
    return new Date(ed.getFullYear(), ed.getMonth(), ed.getDate()) < new Date(now.getFullYear(), now.getMonth(), now.getDate());
};

// Does the student still have an ACTIVE (non-inactive, non-expired) enrollment in ANY of
// these courses? Prevents dropping a student from a multi-course class when only one of
// their enrollments ends. Models via the registry to avoid circular imports.
const hasActiveEnrollmentInAny = async (studentId: any, courseIds: any[]): Promise<boolean> => {
    if (!courseIds || courseIds.length === 0) return false;
    const Enrollment = mongoose.model('Enrollment');
    const enrolls = await Enrollment.find({
        student_id: studentId,
        course_id: { $in: courseIds },
        status: { $ne: 'inactive' },
    }).select('expire_date').lean();
    return (enrolls as any[]).some((e) => !isExpired(e));
};

// Is the student still a member of ANY of these batches?
const isStillInAnyBatch = async (studentId: any, batchIds: any[]): Promise<boolean> => {
    if (!batchIds || batchIds.length === 0) return false;
    const Batch = mongoose.model('Batch');
    const count = await Batch.countDocuments({ _id: { $in: batchIds }, students: studentId });
    return count > 0;
};

// Only real students are ever added (never trainers), consistent with the resolver guard.
const isStudent = async (studentId: any): Promise<boolean> => {
    try {
        const Profile = mongoose.model('Profile');
        const p = await Profile.findById(studentId).select('role').lean();
        return !!p && (p as any).role === 'student';
    } catch {
        return false;
    }
};

/** Student enrolled in a course → add to permanent classes targeting that course. */
export const addStudentToCourseClasses = async (studentId: any, courseId: any): Promise<void> => {
    try {
        if (!studentId || !courseId) return;
        if (!(await isStudent(studentId))) return;
        const ids = await permanentTemplateIds({ student_selection_mode: 'course', selection_course_ids: courseId });
        await addToTemplatesAndOccurrences(ids, studentId);
        if (ids.length) {
            logger.info(`Permanent-class membership: added student ${studentId} to ${ids.length} course-mode class(es) for course ${courseId}`);
        }
    } catch (error: any) {
        logger.error(`addStudentToCourseClasses failed: ${error.message}`);
    }
};

/** Student added to a batch → add to permanent classes targeting that batch. */
export const addStudentToBatchClasses = async (studentId: any, batchId: any): Promise<void> => {
    try {
        if (!studentId || !batchId) return;
        if (!(await isStudent(studentId))) return;
        const ids = await permanentTemplateIds({ student_selection_mode: 'batch', batch_ids: batchId });
        await addToTemplatesAndOccurrences(ids, studentId);
        if (ids.length) {
            logger.info(`Permanent-class membership: added student ${studentId} to ${ids.length} batch-mode class(es) for batch ${batchId}`);
        }
    } catch (error: any) {
        logger.error(`addStudentToBatchClasses failed: ${error.message}`);
    }
};

/** Student becomes a verified student → add to permanent classes targeting all students. */
export const addStudentToAllClasses = async (studentId: any): Promise<void> => {
    try {
        if (!studentId) return;
        if (!(await isStudent(studentId))) return;
        const ids = await permanentTemplateIds({ student_selection_mode: 'all' });
        await addToTemplatesAndOccurrences(ids, studentId);
        if (ids.length) {
            logger.info(`Permanent-class membership: added student ${studentId} to ${ids.length} all-students class(es)`);
        }
    } catch (error: any) {
        logger.error(`addStudentToAllClasses failed: ${error.message}`);
    }
};

/**
 * Student's course access ended (enrollment marked inactive OR expired — both call
 * enrollment.save(), firing the post-save hook). Immediately drop them from course-mode
 * permanent classes they no longer qualify for. Per class we re-check ALL of its courses,
 * so a student keeps the class if they still have active access via another of its courses.
 */
export const removeStudentFromCourseClasses = async (studentId: any, courseId: any): Promise<void> => {
    try {
        if (!studentId || !courseId) return;
        const templates = await ExtraClass.find({
            class_type: 'permanent',
            parent_extra_class_id: null,
            student_selection_mode: 'course',
            selection_course_ids: courseId,
        }).select('_id selection_course_ids').lean();

        const toRemove: any[] = [];
        for (const t of templates as any[]) {
            const stillEligible = await hasActiveEnrollmentInAny(studentId, t.selection_course_ids || []);
            if (!stillEligible) toRemove.push(t._id);
        }
        await removeFromTemplatesAndOccurrences(toRemove, studentId);
        if (toRemove.length) {
            logger.info(`Permanent-class membership: removed student ${studentId} from ${toRemove.length} course-mode class(es) after losing access to course ${courseId}`);
        }
    } catch (error: any) {
        logger.error(`removeStudentFromCourseClasses failed: ${error.message}`);
    }
};

/** Student removed from a batch → drop from batch-mode permanent classes they no longer
 *  belong to (kept if still a member of another of the class's batches). */
export const removeStudentFromBatchClasses = async (studentId: any, batchId: any): Promise<void> => {
    try {
        if (!studentId || !batchId) return;
        const templates = await ExtraClass.find({
            class_type: 'permanent',
            parent_extra_class_id: null,
            student_selection_mode: 'batch',
            batch_ids: batchId,
        }).select('_id batch_ids').lean();

        const toRemove: any[] = [];
        for (const t of templates as any[]) {
            const stillIn = await isStillInAnyBatch(studentId, t.batch_ids || []);
            if (!stillIn) toRemove.push(t._id);
        }
        await removeFromTemplatesAndOccurrences(toRemove, studentId);
        if (toRemove.length) {
            logger.info(`Permanent-class membership: removed student ${studentId} from ${toRemove.length} batch-mode class(es) after removal from batch ${batchId}`);
        }
    } catch (error: any) {
        logger.error(`removeStudentFromBatchClasses failed: ${error.message}`);
    }
};
