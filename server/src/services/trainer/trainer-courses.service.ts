import logger from "@/utils/logger";
import serviceResponse from "@/utils/serviceResponse";
import TrainerCoursesRepository from "@/repository/trainer/trainer-courses.repository";
import { ICourse } from "@/Types/Models.Types";

class TrainerCoursesService {
    private trainerCoursesRepository: TrainerCoursesRepository;

    constructor() {
        this.trainerCoursesRepository = new TrainerCoursesRepository();
    }

    // Get all courses for a trainer
    getTrainerCoursesService = async (trainerId: string) => {
        try {
            console.log('=== TRAINER COURSES SERVICE ===');
            console.log('Processing request for trainer ID:', trainerId);

            // Validate trainer ID
            if (!trainerId || trainerId.trim() === '') {
                logger.error("Invalid trainer ID provided");
                return new serviceResponse<null>(false, 400, "Trainer ID is required", null);
            }

            // Call repository method
            const result = await this.trainerCoursesRepository.getCoursesByTrainerId(trainerId);
            
            console.log('Service result:', result.success ? 'Success' : 'Failed');
            return result;
        } catch (error) {
            logger.error("Error in trainer courses service: " + error);
            return new serviceResponse<null>(false, 500, "Internal server error", null);
        }
    }

    // Get specific course details for a trainer
    getTrainerCourseByIdService = async (trainerId: string, courseId: string) => {
        try {
            console.log('=== TRAINER COURSE BY ID SERVICE ===');
            console.log('Processing request for trainer ID:', trainerId, 'course ID:', courseId);

            // Validate inputs
            if (!trainerId || trainerId.trim() === '') {
                logger.error("Invalid trainer ID provided");
                return new serviceResponse<null>(false, 400, "Trainer ID is required", null);
            }

            if (!courseId || courseId.trim() === '') {
                logger.error("Invalid course ID provided");
                return new serviceResponse<null>(false, 400, "Course ID is required", null);
            }

            // Call repository method
            const result = await this.trainerCoursesRepository.getCourseByIdForTrainer(trainerId, courseId);
            
            console.log('Service result:', result.success ? 'Success' : 'Failed');
            return result;
        } catch (error) {
            logger.error("Error in trainer course by ID service: " + error);
            return new serviceResponse<null>(false, 500, "Internal server error", null);
        }
    }

    // Get courses count for a trainer
    getTrainerCoursesCountService = async (trainerId: string) => {
        try {
            console.log('=== TRAINER COURSES COUNT SERVICE ===');
            console.log('Processing request for trainer ID:', trainerId);

            // Validate trainer ID
            if (!trainerId || trainerId.trim() === '') {
                logger.error("Invalid trainer ID provided");
                return new serviceResponse<null>(false, 400, "Trainer ID is required", null);
            }

            // Call repository method
            const result = await this.trainerCoursesRepository.getCoursesCountByTrainerId(trainerId);
            
            console.log('Service result:', result.success ? 'Success' : 'Failed');
            return result;
        } catch (error) {
            logger.error("Error in trainer courses count service: " + error);
            return new serviceResponse<null>(false, 500, "Internal server error", null);
        }
    }

    // Get published courses for a trainer
    getTrainerPublishedCoursesService = async (trainerId: string) => {
        try {
            console.log('=== TRAINER PUBLISHED COURSES SERVICE ===');
            console.log('Processing request for trainer ID:', trainerId);

            // Validate trainer ID
            if (!trainerId || trainerId.trim() === '') {
                logger.error("Invalid trainer ID provided");
                return new serviceResponse<null>(false, 400, "Trainer ID is required", null);
            }

            // Get all courses first
            const allCoursesResult = await this.trainerCoursesRepository.getCoursesByTrainerId(trainerId);
            
            if (!allCoursesResult.success) {
                return allCoursesResult;
            }

            // Filter published courses
            const publishedCourses = allCoursesResult.data?.filter(course => course.is_published) || [];
            
            console.log('Published courses count:', publishedCourses.length);

            return new serviceResponse<ICourse[]>(true, 200, "Published courses fetched successfully", publishedCourses);
        } catch (error) {
            logger.error("Error in trainer published courses service: " + error);
            return new serviceResponse<null>(false, 500, "Internal server error", null);
        }
    }
}

export default TrainerCoursesService;
