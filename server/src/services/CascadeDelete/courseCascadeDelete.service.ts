import Course from "@/models/Courses/course.model";
import Category from "@/models/Courses/categories.model";
import Profile from "@/models/Profile/profile.model";
import Batch from "@/models/Courses/batches.model";
import BatchSchedule from "@/models/Courses/batch_schedules";
import Curriculum from "@/models/Curriculum/curriculum.model";
import CurriculumSection from "@/models/Curriculum/curriculum_sections.model";
import CurriculumMaterial from "@/models/Curriculum/curriculum_materials.model";
import Enrollment from "@/models/EnrollmentAndStudentManagement/enrollments.model";
import logger from "@/utils/logger";

interface CascadeDeleteResult {
    success: boolean;
    deletedCounts: {
        enrollments: number;
        batchSchedules: number;
        batches: number;
        curriculumMaterials: number;
        curriculumSections: number;
        curriculums: number;
    };
    error?: string;
}

class CourseCascadeDeleteService {
    
    /**
     * Performs cascade delete for a course and all its related data
     * @param courseId - The ID of the course to delete
     * @returns Promise<CascadeDeleteResult>
     */
    static async deleteCourseAndRelatedData(courseId: string): Promise<CascadeDeleteResult> {
        const deletedCounts = {
            enrollments: 0,
            batchSchedules: 0,
            batches: 0,
            curriculumMaterials: 0,
            curriculumSections: 0,
            curriculums: 0
        };

        try {
            // Check if course exists
            const course = await Course.findById(courseId);
            if (!course) {
                return {
                    success: false,
                    deletedCounts,
                    error: "Course not found"
                };
            }

            logger.info(`Starting cascade delete for course: ${courseId}`);

            // 1. Delete all enrollments for this course
            const deletedEnrollments = await Enrollment.deleteMany({ course_id: courseId });
            deletedCounts.enrollments = deletedEnrollments.deletedCount || 0;
            logger.info(`Deleted ${deletedCounts.enrollments} enrollments for course ${courseId}`);

            // 2. Find all batches for this course
            const courseBatches = await Batch.find({ course_id: courseId });
            const batchIds = courseBatches.map(batch => batch._id);
            logger.info(`Found ${batchIds.length} batches for course ${courseId}`);

            // 3. Delete all batch schedules for these batches
            if (batchIds.length > 0) {
                const deletedSchedules = await BatchSchedule.deleteMany({ batch_id: { $in: batchIds } });
                deletedCounts.batchSchedules = deletedSchedules.deletedCount || 0;
                logger.info(`Deleted ${deletedCounts.batchSchedules} batch schedules for course ${courseId}`);
            }

            // 4. Delete all batches for this course
            const deletedBatches = await Batch.deleteMany({ course_id: courseId });
            deletedCounts.batches = deletedBatches.deletedCount || 0;
            logger.info(`Deleted ${deletedCounts.batches} batches for course ${courseId}`);

            // 5. Find all curriculums for this course
            const courseCurriculums = await Curriculum.find({ course_id: courseId });
            const curriculumIds = courseCurriculums.map(curriculum => curriculum._id);
            logger.info(`Found ${curriculumIds.length} curriculums for course ${courseId}`);

            // 6. Find all sections for these curriculums
            const curriculumSections = await CurriculumSection.find({ curriculum_id: { $in: curriculumIds } });
            const sectionIds = curriculumSections.map(section => section._id);
            logger.info(`Found ${sectionIds.length} curriculum sections for course ${courseId}`);

            // 7. Delete all materials for these sections
            if (sectionIds.length > 0) {
                const deletedMaterials = await CurriculumMaterial.deleteMany({ section_id: { $in: sectionIds } });
                deletedCounts.curriculumMaterials = deletedMaterials.deletedCount || 0;
                logger.info(`Deleted ${deletedCounts.curriculumMaterials} curriculum materials for course ${courseId}`);
            }

            // 8. Delete all curriculum sections
            if (curriculumIds.length > 0) {
                const deletedSections = await CurriculumSection.deleteMany({ curriculum_id: { $in: curriculumIds } });
                deletedCounts.curriculumSections = deletedSections.deletedCount || 0;
                logger.info(`Deleted ${deletedCounts.curriculumSections} curriculum sections for course ${courseId}`);
            }

            // 9. Delete all curriculums for this course
            const deletedCurriculums = await Curriculum.deleteMany({ course_id: courseId });
            deletedCounts.curriculums = deletedCurriculums.deletedCount || 0;
            logger.info(`Deleted ${deletedCounts.curriculums} curriculums for course ${courseId}`);

            // 10. Remove course from category
            if (course.category) {
                await Category.findByIdAndUpdate(
                    course.category,
                    { $pull: { courses: courseId } },
                    { new: true }
                );
                logger.info(`Removed course ${courseId} from category ${course.category}`);
            }

            // 11. Remove course from trainers
            if (course.trainers && course.trainers.length > 0) {
                await Profile.updateMany(
                    { _id: { $in: course.trainers } },
                    { $pull: { courses: courseId } }
                );
                logger.info(`Removed course ${courseId} from ${course.trainers.length} trainers`);
            }

            // 12. Finally, delete the course itself
            const deletedCourse = await Course.findByIdAndDelete(courseId);
            if (!deletedCourse) {
                logger.error("Course could not be deleted after cascade cleanup");
                return {
                    success: false,
                    deletedCounts,
                    error: "Course could not be deleted after cleanup"
                };
            }

            logger.info(`Successfully completed cascade delete for course: ${courseId}`);
            return {
                success: true,
                deletedCounts
            };

        } catch (error) {
            logger.error(`Error during cascade delete for course ${courseId}: ${error}`);
            return {
                success: false,
                deletedCounts,
                error: `Error occurred during course deletion: ${error}`
            };
        }
    }

    /**
     * Gets a summary of what will be deleted for a course
     * @param courseId - The ID of the course
     * @returns Promise with counts of related data
     */
    static async getDeletionSummary(courseId: string): Promise<{
        course: any;
        counts: {
            enrollments: number;
            batches: number;
            batchSchedules: number;
            curriculums: number;
            curriculumSections: number;
            curriculumMaterials: number;
        };
    } | null> {
        try {
            const course = await Course.findById(courseId);
            if (!course) {
                return null;
            }

            const enrollments = await Enrollment.countDocuments({ course_id: courseId });
            const batches = await Batch.find({ course_id: courseId });
            const batchIds = batches.map(batch => batch._id);
            const batchSchedules = batchIds.length > 0 ? await BatchSchedule.countDocuments({ batch_id: { $in: batchIds } }) : 0;
            const curriculums = await Curriculum.find({ course_id: courseId });
            const curriculumIds = curriculums.map(curriculum => curriculum._id);
            const curriculumSections = curriculumIds.length > 0 ? await CurriculumSection.find({ curriculum_id: { $in: curriculumIds } }) : [];
            const sectionIds = curriculumSections.map(section => section._id);
            const curriculumMaterials = sectionIds.length > 0 ? await CurriculumMaterial.countDocuments({ section_id: { $in: sectionIds } }) : 0;

            return {
                course,
                counts: {
                    enrollments,
                    batches: batches.length,
                    batchSchedules,
                    curriculums: curriculums.length,
                    curriculumSections: curriculumSections.length,
                    curriculumMaterials
                }
            };
        } catch (error) {
            logger.error(`Error getting deletion summary for course ${courseId}: ${error}`);
            return null;
        }
    }
}

export default CourseCascadeDeleteService;
