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
