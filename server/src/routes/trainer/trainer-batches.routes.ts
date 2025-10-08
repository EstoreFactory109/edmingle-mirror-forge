import { Router } from "express";
import TrainerBatchesController from "@/controller/trainer-batches.controller";
import authenticate from "@/middleware/auth/auth.middleware";

const router = Router();
const trainerBatchesController = new TrainerBatchesController();

// Apply authentication middleware to all routes
router.use(authenticate);

// Routes for trainer batches
router.get("/", trainerBatchesController.getTrainerBatches);
router.get("/count", trainerBatchesController.getTrainerBatchesCount);
router.get("/active", trainerBatchesController.getTrainerActiveBatches);
router.get("/upcoming", trainerBatchesController.getTrainerUpcomingBatches);
router.get("/course/:courseId", trainerBatchesController.getTrainerBatchesByCourseId);
router.get("/:batchId", trainerBatchesController.getTrainerBatchById);

export default router;
