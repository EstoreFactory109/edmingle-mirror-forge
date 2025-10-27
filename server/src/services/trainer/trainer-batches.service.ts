import logger from "@/utils/logger";
import serviceResponse from "@/utils/serviceResponse";
import TrainerBatchesRepository from "@/repository/trainer/trainer-batches.repository";
import { IBatch } from "@/Types/Models.Types";

class TrainerBatchesService {
    private trainerBatchesRepository: TrainerBatchesRepository;

    constructor() {
        this.trainerBatchesRepository = new TrainerBatchesRepository();
    }

    // Get all batches for a trainer
    getTrainerBatchesService = async (trainerId: string) => {
        try {
            console.log('=== TRAINER BATCHES SERVICE ===');
            console.log('Processing request for trainer ID:', trainerId);

            // Validate trainer ID
            if (!trainerId || trainerId.trim() === '') {
                logger.error("Invalid trainer ID provided");
                return new serviceResponse<null>(false, 400, "Trainer ID is required", null);
            }

            // Call repository method
            const result = await this.trainerBatchesRepository.getBatchesByTrainerId(trainerId);
            
            console.log('Service result:', result.success ? 'Success' : 'Failed');
            return result;
        } catch (error) {
            logger.error("Error in trainer batches service: " + error);
            return new serviceResponse<null>(false, 500, "Internal server error", null);
        }
    }

    // Get specific batch details for a trainer
    getTrainerBatchByIdService = async (trainerId: string, batchId: string) => {
        try {
            console.log('=== TRAINER BATCH BY ID SERVICE ===');
            console.log('Processing request for trainer ID:', trainerId, 'batch ID:', batchId);

            // Validate inputs
            if (!trainerId || trainerId.trim() === '') {
                logger.error("Invalid trainer ID provided");
                return new serviceResponse<null>(false, 400, "Trainer ID is required", null);
            }

            if (!batchId || batchId.trim() === '') {
                logger.error("Invalid batch ID provided");
                return new serviceResponse<null>(false, 400, "Batch ID is required", null);
            }

            // Call repository method
            const result = await this.trainerBatchesRepository.getBatchByIdForTrainer(trainerId, batchId);
            
            console.log('Service result:', result.success ? 'Success' : 'Failed');
            return result;
        } catch (error) {
            logger.error("Error in trainer batch by ID service: " + error);
            return new serviceResponse<null>(false, 500, "Internal server error", null);
        }
    }

    // Get batches count for a trainer
    getTrainerBatchesCountService = async (trainerId: string) => {
        try {
            console.log('=== TRAINER BATCHES COUNT SERVICE ===');
            console.log('Processing request for trainer ID:', trainerId);

            // Validate trainer ID
            if (!trainerId || trainerId.trim() === '') {
                logger.error("Invalid trainer ID provided");
                return new serviceResponse<null>(false, 400, "Trainer ID is required", null);
            }

            // Call repository method
            const result = await this.trainerBatchesRepository.getBatchesCountByTrainerId(trainerId);
            
            console.log('Service result:', result.success ? 'Success' : 'Failed');
            return result;
        } catch (error) {
            logger.error("Error in trainer batches count service: " + error);
            return new serviceResponse<null>(false, 500, "Internal server error", null);
        }
    }

    // Get batches for a specific course by trainer
    getTrainerBatchesByCourseIdService = async (trainerId: string, courseId: string) => {
        try {
            console.log('=== TRAINER BATCHES BY COURSE SERVICE ===');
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
            const result = await this.trainerBatchesRepository.getBatchesByCourseIdForTrainer(trainerId, courseId);
            
            console.log('Service result:', result.success ? 'Success' : 'Failed');
            return result;
        } catch (error) {
            logger.error("Error in trainer batches by course service: " + error);
            return new serviceResponse<null>(false, 500, "Internal server error", null);
        }
    }

    // Get active batches for a trainer
    getTrainerActiveBatchesService = async (trainerId: string) => {
        try {
            console.log('=== TRAINER ACTIVE BATCHES SERVICE ===');
            console.log('Processing request for trainer ID:', trainerId);

            // Validate trainer ID
            if (!trainerId || trainerId.trim() === '') {
                logger.error("Invalid trainer ID provided");
                return new serviceResponse<null>(false, 400, "Trainer ID is required", null);
            }

            // Call repository method
            const result = await this.trainerBatchesRepository.getActiveBatchesByTrainerId(trainerId);
            
            console.log('Service result:', result.success ? 'Success' : 'Failed');
            return result;
        } catch (error) {
            logger.error("Error in trainer active batches service: " + error);
            return new serviceResponse<null>(false, 500, "Internal server error", null);
        }
    }

    // Get upcoming batches for a trainer (start date in future)
    getTrainerUpcomingBatchesService = async (trainerId: string) => {
        try {
            console.log('=== TRAINER UPCOMING BATCHES SERVICE ===');
            console.log('Processing request for trainer ID:', trainerId);

            // Validate trainer ID
            if (!trainerId || trainerId.trim() === '') {
                logger.error("Invalid trainer ID provided");
                return new serviceResponse<null>(false, 400, "Trainer ID is required", null);
            }

            // Get all batches first
            const allBatchesResult = await this.trainerBatchesRepository.getBatchesByTrainerId(trainerId);
            
            if (!allBatchesResult.success) {
                return allBatchesResult;
            }

            // Filter upcoming batches (start date in future)
            const currentDate = new Date();
            const upcomingBatches = allBatchesResult.data?.filter(batch => 
                new Date(batch.start_date) > currentDate
            ) || [];
            
            console.log('Upcoming batches count:', upcomingBatches.length);

            return new serviceResponse<IBatch[]>(true, 200, "Upcoming batches fetched successfully", upcomingBatches);
        } catch (error) {
            logger.error("Error in trainer upcoming batches service: " + error);
            return new serviceResponse<null>(false, 500, "Internal server error", null);
        }
    }
}

export default TrainerBatchesService;
