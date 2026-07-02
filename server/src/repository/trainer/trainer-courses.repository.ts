import logger from "@/utils/logger";
import serviceResponse from "@/utils/serviceResponse";
import Profile from "@/models/Profile/profile.model";
import Course from "@/models/Courses/course.model";
import { ICourse } from "@/Types/Models.Types";
import { isCourseHiddenForRole, visibleCourseQuery } from "@/utils/courseVisibility";

class TrainerCoursesRepository {
    
    // Get courses assigned to a trainer
    getCoursesByTrainerId = async (trainerId: string) => {
        try {
            console.log('=== TRAINER COURSES REPOSITORY ===');
            console.log('Getting courses for trainer ID:', trainerId);
            
            // First verify the trainer exists
            const trainer = await Profile.findById(trainerId).select("role");
            
            if (!trainer) {
                logger.error("Trainer not found");
                return new serviceResponse<null>(false, 404, "Trainer not found", null);
            }

            if (trainer.role !== "trainer") {
                logger.error("User is not a trainer");
                return new serviceResponse<null>(false, 403, "User is not a trainer", null);
            }

            // Get courses where trainer is assigned (both published and unpublished),
            // excluding any course hidden from trainers (hidden_from 'trainers' or 'all').
            // This matches the client filter (filterCoursesByRole) and the detail-endpoint
            // gate below, so the trainer can never receive a hidden-from-trainer course.
            const courses = await Course.find({
                trainers: trainerId,
                ...visibleCourseQuery('trainer')
            })
            .populate({
                path: 'category',
                select: 'name'
            })
            .populate({
                path: 'created_by',
                select: 'first_name last_name'
            })
            .sort({ createdAt: -1 });

            console.log('Found courses:', courses.length);
            if (courses.length > 0) {
                console.log('First course:', courses[0].title);
            }

            return new serviceResponse<ICourse[]>(true, 200, "Trainer courses fetched successfully", courses);
        } catch (error) {
            logger.error("Error fetching trainer courses: " + error);
            return new serviceResponse<null>(false, 500, "Could not fetch trainer courses", null);
        }
    }

    // Get course details by course ID for a specific trainer
    getCourseByIdForTrainer = async (trainerId: string, courseId: string) => {
        try {
            console.log('=== TRAINER COURSE BY ID REPOSITORY ===');
            console.log('Getting course:', courseId, 'for trainer:', trainerId);
            
            // Verify trainer exists
            const trainer = await Profile.findById(trainerId).select("role");
            
            if (!trainer) {
                logger.error("Trainer not found");
                return new serviceResponse<null>(false, 404, "Trainer not found", null);
            }

            if (trainer.role !== "trainer") {
                logger.error("User is not a trainer");
                return new serviceResponse<null>(false, 403, "User is not a trainer", null);
            }

            // Get course and verify trainer is assigned to it and course is published
            const course = await Course.findOne({
                _id: courseId,
                trainers: trainerId,
                is_published: true
            })
            .populate({
                path: 'category',
                select: 'name description'
            })
            .populate({
                path: 'created_by',
                select: 'first_name last_name email'
            })
            .populate({
                path: 'curriculums',
                select: 'name display sections_count course_id created_from'
            });

            if (!course) {
                logger.error("Course not found or trainer not assigned to this course");
                return new serviceResponse<null>(false, 404, "Course not found or access denied", null);
            }

            // Even when assigned, a trainer must not open (by direct URL) a course that
            // is hidden from trainers (hidden_from 'trainers' or 'all').
            if (isCourseHiddenForRole((course as any).hidden, (course as any).hidden_from, 'trainer')) {
                logger.error("Course not found - hidden from trainers");
                return new serviceResponse<null>(false, 404, "Course not found or access denied", null);
            }

            console.log('Course found:', course.title);

            return new serviceResponse<ICourse>(true, 200, "Course details fetched successfully", course);
        } catch (error) {
            logger.error("Error fetching course details: " + error);
            return new serviceResponse<null>(false, 500, "Could not fetch course details", null);
        }
    }

    // Get courses count for a trainer
    getCoursesCountByTrainerId = async (trainerId: string) => {
        try {
            console.log('=== TRAINER COURSES COUNT REPOSITORY ===');
            console.log('Getting courses count for trainer ID:', trainerId);
            
            // Verify trainer exists
            const trainer = await Profile.findById(trainerId).select("role");
            
            if (!trainer) {
                logger.error("Trainer not found");
                return new serviceResponse<null>(false, 404, "Trainer not found", null);
            }

            if (trainer.role !== "trainer") {
                logger.error("User is not a trainer");
                return new serviceResponse<null>(false, 403, "User is not a trainer", null);
            }

            // Count courses where trainer is assigned (both published and unpublished),
            // excluding courses hidden from trainers so the count matches the list above.
            const count = await Course.countDocuments({
                trainers: trainerId,
                ...visibleCourseQuery('trainer')
            });

            console.log('Courses count:', count);

            return new serviceResponse<{ count: number }>(true, 200, "Courses count fetched successfully", { count });
        } catch (error) {
            logger.error("Error fetching courses count: " + error);
            return new serviceResponse<null>(false, 500, "Could not fetch courses count", null);
        }
    }
}

export default TrainerCoursesRepository;
