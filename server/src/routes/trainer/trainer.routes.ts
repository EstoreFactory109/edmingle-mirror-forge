import express from "express";
import trainerController from "@/controller/trainer.controller";
import authenticate from "@/middleware/auth/auth.middleware";
import nextTokenMiddlewareForTrainer from "@/middleware/NextToken/nextTokenForTrainer.middleware";


const router = express.Router();

router.post("/login-trainer",trainerController.loginUser);

router.post("/create-trainer", authenticate,trainerController.createUser);

router.get("/logout-trainer", authenticate,trainerController.logoutUser);

router.get("/get-all-trainers", authenticate, nextTokenMiddlewareForTrainer, trainerController.getAllTrainers);

// Trainer profile routes
router.get("/profile", authenticate, trainerController.getTrainerProfile);
router.put("/profile", authenticate, trainerController.updateTrainerProfile);

// Trainer courses and batches routes
router.get("/courses", authenticate, trainerController.getTrainerCourses);
router.get("/batches", authenticate, trainerController.getTrainerBatches);

// Trainer dashboard routes
router.get("/dashboard/stats", authenticate, trainerController.getTrainerDashboardStats);
router.get("/dashboard/upcoming-classes", authenticate, trainerController.getTrainerUpcomingClasses);
router.get("/dashboard/recent-recordings", authenticate, trainerController.getTrainerRecentRecordings);
router.get("/dashboard/student-progress", authenticate, trainerController.getTrainerStudentProgress);

export default router ;