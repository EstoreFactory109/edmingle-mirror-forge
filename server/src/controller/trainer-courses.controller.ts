import { Request, Response } from "express";
import logger from "@/utils/logger";
import TrainerCoursesService from "@/services/trainer/trainer-courses.service";
import { filterCurriculumHierarchy } from "@/utils/displayFilter";

class TrainerCoursesController {
    private trainerCoursesService: TrainerCoursesService;

    constructor() {
        this.trainerCoursesService = new TrainerCoursesService();
    }

    // Get all courses for a trainer
    getTrainerCourses = async (req: Request, res: Response) => {
        try {
            console.log('=== TRAINER COURSES CONTROLLER ===');
            console.log('Request received for trainer courses');
            console.log('User ID from request:', req.User?.userId);

            const trainerId = req.User?.userId;

            if (!trainerId) {
                console.log('No trainer ID found in request');
                return res.status(401).json({
                    success: false,
                    message: "Unauthorized - No trainer ID found",
                    status: 401
                });
            }

            const result = await this.trainerCoursesService.getTrainerCoursesService(trainerId);

            console.log('Controller result:', result.success ? 'Success' : 'Failed');
            console.log('Response status:', result.status);
            console.log('Response message:', result.message);

            return res.status(result.status).json({
                success: result.success,
                message: result.message,
                data: result.data,
                status: result.status
            });
        } catch (error) {
            console.error('Error in trainer courses controller:', error);
            logger.error("Error in trainer courses controller: " + error);
            return res.status(500).json({
                success: false,
                message: "Internal server error",
                status: 500
            });
        }
    }

    // Get specific course details for a trainer
    getTrainerCourseById = async (req: Request, res: Response) => {
        try {
            console.log('=== TRAINER COURSE BY ID CONTROLLER ===');
            console.log('Request received for course details');
            console.log('User ID from request:', req.User?.userId);
            console.log('Course ID from params:', req.params.courseId);

            const trainerId = req.User?.userId;
            const courseId = req.params.courseId;

            if (!trainerId) {
                console.log('No trainer ID found in request');
                return res.status(401).json({
                    success: false,
                    message: "Unauthorized - No trainer ID found",
                    status: 401
                });
            }

            if (!courseId) {
                console.log('No course ID provided');
                return res.status(400).json({
                    success: false,
                    message: "Course ID is required",
                    status: 400
                });
            }

            const result = await this.trainerCoursesService.getTrainerCourseByIdService(trainerId, courseId);

            // Apply display filtering to curriculum data based on trainer role
            if (result.success && result.data && result.data.curriculums) {
                const userRole = 'trainer'; // This endpoint is specifically for trainers
                console.log("Applying display filtering to curriculums for trainer role");
                const curriculumsToFilter = result.data.curriculums as any[];
                const filteredCurriculums = curriculumsToFilter
                    .map((curriculum: any) => filterCurriculumHierarchy(curriculum, userRole))
                    .filter((curriculum: any) => curriculum !== null); // Remove null results (hidden curriculums)
                
                console.log("Original curriculums count:", curriculumsToFilter.length);
                console.log("Filtered curriculums count:", filteredCurriculums.length);
                
                (result.data as any).curriculums = filteredCurriculums;
            }

            console.log('Controller result:', result.success ? 'Success' : 'Failed');
            console.log('Response status:', result.status);

            return res.status(result.status).json({
                success: result.success,
                message: result.message,
                data: result.data,
                status: result.status
            });
        } catch (error) {
            console.error('Error in trainer course by ID controller:', error);
            logger.error("Error in trainer course by ID controller: " + error);
            return res.status(500).json({
                success: false,
                message: "Internal server error",
                status: 500
            });
        }
    }

    // Get courses count for a trainer
    getTrainerCoursesCount = async (req: Request, res: Response) => {
        try {
            console.log('=== TRAINER COURSES COUNT CONTROLLER ===');
            console.log('Request received for courses count');
            console.log('User ID from request:', req.User?.userId);

            const trainerId = req.User?.userId;

            if (!trainerId) {
                console.log('No trainer ID found in request');
                return res.status(401).json({
                    success: false,
                    message: "Unauthorized - No trainer ID found",
                    status: 401
                });
            }

            const result = await this.trainerCoursesService.getTrainerCoursesCountService(trainerId);

            console.log('Controller result:', result.success ? 'Success' : 'Failed');
            console.log('Response status:', result.status);

            return res.status(result.status).json({
                success: result.success,
                message: result.message,
                data: result.data,
                status: result.status
            });
        } catch (error) {
            console.error('Error in trainer courses count controller:', error);
            logger.error("Error in trainer courses count controller: " + error);
            return res.status(500).json({
                success: false,
                message: "Internal server error",
                status: 500
            });
        }
    }

    // Get published courses for a trainer
    getTrainerPublishedCourses = async (req: Request, res: Response) => {
        try {
            console.log('=== TRAINER PUBLISHED COURSES CONTROLLER ===');
            console.log('Request received for published courses');
            console.log('User ID from request:', req.User?.userId);

            const trainerId = req.User?.userId;

            if (!trainerId) {
                console.log('No trainer ID found in request');
                return res.status(401).json({
                    success: false,
                    message: "Unauthorized - No trainer ID found",
                    status: 401
                });
            }

            const result = await this.trainerCoursesService.getTrainerPublishedCoursesService(trainerId);

            console.log('Controller result:', result.success ? 'Success' : 'Failed');
            console.log('Response status:', result.status);

            return res.status(result.status).json({
                success: result.success,
                message: result.message,
                data: result.data,
                status: result.status
            });
        } catch (error) {
            console.error('Error in trainer published courses controller:', error);
            logger.error("Error in trainer published courses controller: " + error);
            return res.status(500).json({
                success: false,
                message: "Internal server error",
                status: 500
            });
        }
    }
}

export default TrainerCoursesController;
