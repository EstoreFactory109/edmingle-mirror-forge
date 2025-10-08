import logger from "@/utils/logger";
import serviceResponse from "@/utils/serviceResponse";
import Profile from "@/models/Profile/profile.model";
import Batch from "@/models/Courses/batches.model";
import Course from "@/models/Courses/course.model";
import { IBatch } from "@/Types/Models.Types";

class TrainerBatchesRepository {
    
    // Get batches assigned to a trainer
    getBatchesByTrainerId = async (trainerId: string) => {
        try {
            console.log('=== TRAINER BATCHES REPOSITORY ===');
            console.log('Getting batches for trainer ID:', trainerId);
            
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

            // Get batches where trainer is assigned
            const batches = await Batch.find({
                trainer_id: trainerId
            })
            .populate({
                path: 'course_id',
                select: 'title description price image_url duration_hours',
                populate: {
                    path: 'category',
                    select: 'name'
                }
            })
            .populate({
                path: 'students',
                select: 'first_name last_name email phone'
            })
            .sort({ createdAt: -1 });

            console.log('Found batches:', batches.length);
            if (batches.length > 0) {
                console.log('First batch:', batches[0].title);
            }

            return new serviceResponse<IBatch[]>(true, 200, "Trainer batches fetched successfully", batches);
        } catch (error) {
            logger.error("Error fetching trainer batches: " + error);
            return new serviceResponse<null>(false, 500, "Could not fetch trainer batches", null);
        }
    }

    // Get batch details by batch ID for a specific trainer
    getBatchByIdForTrainer = async (trainerId: string, batchId: string) => {
        try {
            console.log('=== TRAINER BATCH BY ID REPOSITORY ===');
            console.log('Getting batch:', batchId, 'for trainer:', trainerId);
            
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

            // Get batch and verify trainer is assigned to it
            const batch = await Batch.findOne({
                _id: batchId,
                trainer_id: trainerId
            })
            .populate({
                path: 'course_id',
                select: 'title description price image_url duration_hours types',
                populate: {
                    path: 'category',
                    select: 'name description'
                }
            })
            .populate({
                path: 'students',
                select: 'first_name last_name email phone role'
            });

            if (!batch) {
                logger.error("Batch not found or trainer not assigned to this batch");
                return new serviceResponse<null>(false, 404, "Batch not found or access denied", null);
            }

            console.log('Batch found:', batch.title);

            return new serviceResponse<IBatch>(true, 200, "Batch details fetched successfully", batch);
        } catch (error) {
            logger.error("Error fetching batch details: " + error);
            return new serviceResponse<null>(false, 500, "Could not fetch batch details", null);
        }
    }

    // Get batches count for a trainer
    getBatchesCountByTrainerId = async (trainerId: string) => {
        try {
            console.log('=== TRAINER BATCHES COUNT REPOSITORY ===');
            console.log('Getting batches count for trainer ID:', trainerId);
            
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

            // Count batches where trainer is assigned
            const count = await Batch.countDocuments({
                trainer_id: trainerId
            });

            console.log('Batches count:', count);

            return new serviceResponse<{ count: number }>(true, 200, "Batches count fetched successfully", { count });
        } catch (error) {
            logger.error("Error fetching batches count: " + error);
            return new serviceResponse<null>(false, 500, "Could not fetch batches count", null);
        }
    }

    // Get batches for a specific course by trainer
    getBatchesByCourseIdForTrainer = async (trainerId: string, courseId: string) => {
        try {
            console.log('=== TRAINER BATCHES BY COURSE REPOSITORY ===');
            console.log('Getting batches for course:', courseId, 'and trainer:', trainerId);
            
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

            // Verify trainer is assigned to the course
            const course = await Course.findOne({
                _id: courseId,
                trainers: trainerId
            });

            if (!course) {
                logger.error("Course not found or trainer not assigned to this course");
                return new serviceResponse<null>(false, 404, "Course not found or access denied", null);
            }

            // Get batches for the course where trainer is assigned
            const batches = await Batch.find({
                course_id: courseId,
                trainer_id: trainerId
            })
            .populate({
                path: 'course_id',
                select: 'title description price'
            })
            .populate({
                path: 'students',
                select: 'first_name last_name email'
            })
            .sort({ start_date: 1 });

            console.log('Found batches for course:', batches.length);

            return new serviceResponse<IBatch[]>(true, 200, "Course batches fetched successfully", batches);
        } catch (error) {
            logger.error("Error fetching course batches: " + error);
            return new serviceResponse<null>(false, 500, "Could not fetch course batches", null);
        }
    }

    // Get active batches for a trainer (current date between start and end date)
    getActiveBatchesByTrainerId = async (trainerId: string) => {
        try {
            console.log('=== TRAINER ACTIVE BATCHES REPOSITORY ===');
            console.log('Getting active batches for trainer ID:', trainerId);
            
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

            const currentDate = new Date();

            // Get active batches (current date between start and end date)
            const activeBatches = await Batch.find({
                trainer_id: trainerId,
                start_date: { $lte: currentDate },
                end_date: { $gte: currentDate }
            })
            .populate({
                path: 'course_id',
                select: 'title description price image_url',
                populate: {
                    path: 'category',
                    select: 'name'
                }
            })
            .populate({
                path: 'students',
                select: 'first_name last_name email'
            })
            .sort({ start_date: 1 });

            console.log('Found active batches:', activeBatches.length);

            return new serviceResponse<IBatch[]>(true, 200, "Active batches fetched successfully", activeBatches);
        } catch (error) {
            logger.error("Error fetching active batches: " + error);
            return new serviceResponse<null>(false, 500, "Could not fetch active batches", null);
        }
    }
}

export default TrainerBatchesRepository;
