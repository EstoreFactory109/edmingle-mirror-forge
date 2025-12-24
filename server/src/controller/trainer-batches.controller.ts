import { Request, Response } from "express";
import logger from "@/utils/logger";
import TrainerBatchesService from "@/services/trainer/trainer-batches.service";

class TrainerBatchesController {
    private trainerBatchesService: TrainerBatchesService;

    constructor() {
        this.trainerBatchesService = new TrainerBatchesService();
    }

    // Get all batches for a trainer
    getTrainerBatches = async (req: Request, res: Response) => {
        try {
            console.log('=== TRAINER BATCHES CONTROLLER ===');
            console.log('Request received for trainer batches');
            console.log('User ID from request:', req.User?.userId);
            console.log('Query params:', req.query);

            // Support both trainer accessing their own batches and admin accessing specific trainer's batches
            let trainerId = req.query.trainerId as string;
            
            // If no trainerId in query, use the authenticated user's ID (for trainer accessing their own batches)
            if (!trainerId) {
                trainerId = req.User?.userId || '';
            }

            if (!trainerId) {
                console.log('No trainer ID found in request');
                return res.status(401).json({
                    success: false,
                    message: "Unauthorized - No trainer ID found",
                    status: 401
                });
            }

            console.log('Using trainer ID:', trainerId);
            const result = await this.trainerBatchesService.getTrainerBatchesService(trainerId);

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
            console.error('Error in trainer batches controller:', error);
            logger.error("Error in trainer batches controller: " + error);
            return res.status(500).json({
                success: false,
                message: "Internal server error",
                status: 500
            });
        }
    }

    // Get specific batch details for a trainer
    getTrainerBatchById = async (req: Request, res: Response) => {
        try {
            console.log('=== TRAINER BATCH BY ID CONTROLLER ===');
            console.log('Request received for batch details');
            console.log('User ID from request:', req.User?.userId);
            console.log('Batch ID from params:', req.params.batchId);

            const trainerId = req.User?.userId;
            const batchId = req.params.batchId;

            if (!trainerId) {
                console.log('No trainer ID found in request');
                return res.status(401).json({
                    success: false,
                    message: "Unauthorized - No trainer ID found",
                    status: 401
                });
            }

            if (!batchId) {
                console.log('No batch ID provided');
                return res.status(400).json({
                    success: false,
                    message: "Batch ID is required",
                    status: 400
                });
            }

            const result = await this.trainerBatchesService.getTrainerBatchByIdService(trainerId, batchId);

            console.log('Controller result:', result.success ? 'Success' : 'Failed');
            console.log('Response status:', result.status);

            return res.status(result.status).json({
                success: result.success,
                message: result.message,
                data: result.data,
                status: result.status
            });
        } catch (error) {
            console.error('Error in trainer batch by ID controller:', error);
            logger.error("Error in trainer batch by ID controller: " + error);
            return res.status(500).json({
                success: false,
                message: "Internal server error",
                status: 500
            });
        }
    }

    // Get batches count for a trainer
    getTrainerBatchesCount = async (req: Request, res: Response) => {
        try {
            console.log('=== TRAINER BATCHES COUNT CONTROLLER ===');
            console.log('Request received for batches count');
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

            const result = await this.trainerBatchesService.getTrainerBatchesCountService(trainerId);

            console.log('Controller result:', result.success ? 'Success' : 'Failed');
            console.log('Response status:', result.status);

            return res.status(result.status).json({
                success: result.success,
                message: result.message,
                data: result.data,
                status: result.status
            });
        } catch (error) {
            console.error('Error in trainer batches count controller:', error);
            logger.error("Error in trainer batches count controller: " + error);
            return res.status(500).json({
                success: false,
                message: "Internal server error",
                status: 500
            });
        }
    }

    // Get batches for a specific course by trainer
    getTrainerBatchesByCourseId = async (req: Request, res: Response) => {
        try {
            console.log('=== TRAINER BATCHES BY COURSE CONTROLLER ===');
            console.log('Request received for course batches');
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

            const result = await this.trainerBatchesService.getTrainerBatchesByCourseIdService(trainerId, courseId);

            console.log('Controller result:', result.success ? 'Success' : 'Failed');
            console.log('Response status:', result.status);

            return res.status(result.status).json({
                success: result.success,
                message: result.message,
                data: result.data,
                status: result.status
            });
        } catch (error) {
            console.error('Error in trainer batches by course controller:', error);
            logger.error("Error in trainer batches by course controller: " + error);
            return res.status(500).json({
                success: false,
                message: "Internal server error",
                status: 500
            });
        }
    }

    // Get active batches for a trainer
    getTrainerActiveBatches = async (req: Request, res: Response) => {
        try {
            console.log('=== TRAINER ACTIVE BATCHES CONTROLLER ===');
            console.log('Request received for active batches');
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

            const result = await this.trainerBatchesService.getTrainerActiveBatchesService(trainerId);

            console.log('Controller result:', result.success ? 'Success' : 'Failed');
            console.log('Response status:', result.status);

            return res.status(result.status).json({
                success: result.success,
                message: result.message,
                data: result.data,
                status: result.status
            });
        } catch (error) {
            console.error('Error in trainer active batches controller:', error);
            logger.error("Error in trainer active batches controller: " + error);
            return res.status(500).json({
                success: false,
                message: "Internal server error",
                status: 500
            });
        }
    }

    // Get upcoming batches for a trainer
    getTrainerUpcomingBatches = async (req: Request, res: Response) => {
        try {
            console.log('=== TRAINER UPCOMING BATCHES CONTROLLER ===');
            console.log('Request received for upcoming batches');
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

            const result = await this.trainerBatchesService.getTrainerUpcomingBatchesService(trainerId);

            console.log('Controller result:', result.success ? 'Success' : 'Failed');
            console.log('Response status:', result.status);

            return res.status(result.status).json({
                success: result.success,
                message: result.message,
                data: result.data,
                status: result.status
            });
        } catch (error) {
            console.error('Error in trainer upcoming batches controller:', error);
            logger.error("Error in trainer upcoming batches controller: " + error);
            return res.status(500).json({
                success: false,
                message: "Internal server error",
                status: 500
            });
        }
    }
}

export default TrainerBatchesController;
