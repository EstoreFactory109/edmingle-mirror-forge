import { Router } from "express";
import TrainerCoursesController from "@/controller/trainer-courses.controller";
import authenticate from "@/middleware/auth/auth.middleware";

const router = Router();
const trainerCoursesController = new TrainerCoursesController();

// Apply authentication middleware to all routes
router.use(authenticate);

// Routes for trainer courses
router.get("/", trainerCoursesController.getTrainerCourses);
router.get("/count", trainerCoursesController.getTrainerCoursesCount);
router.get("/published", trainerCoursesController.getTrainerPublishedCourses);
router.get("/:courseId", trainerCoursesController.getTrainerCourseById);

export default router;
