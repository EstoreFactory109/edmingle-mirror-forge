import { Router } from "express";
import RecordingController from "@/controller/recording.controller";
import authenticate from "@/middleware/auth/auth.middleware";

const router = Router();

// Apply authentication middleware to all routes
router.use(authenticate);

// Get all recordings for admin
router.get('/admin/all', RecordingController.getAllRecordings);

// Get recordings for student
router.get('/student', RecordingController.getStudentRecordings);

// Get recordings for trainer
router.get('/trainer', RecordingController.getTrainerRecordings);

export default router;
