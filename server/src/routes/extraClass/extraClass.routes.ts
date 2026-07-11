import express from "express";
import extraClassController from "@/controller/extraClass.controller";
import authenticate from "@/middleware/auth/auth.middleware";

const router = express.Router();

// Extra Class CRUD Operations (Admin)
router.post("/create", authenticate, extraClassController.createExtraClass);
router.get("/all", authenticate, extraClassController.getAllExtraClasses);
router.get("/by-id/:id", extraClassController.getExtraClassById);
router.put("/update/:id", authenticate, extraClassController.updateExtraClass);
router.delete("/delete/:id", authenticate, extraClassController.deleteExtraClass);

// Get by trainer ID (Admin)
router.get("/by-trainer/:trainerId", authenticate, extraClassController.getExtraClassesByTrainerId);

// Get today's extra classes
router.get("/today", extraClassController.getTodayExtraClasses);

// Trainer-specific endpoints
router.get("/trainer/my-classes", authenticate, extraClassController.getExtraClassesForTrainer);

// Student-specific endpoints
router.get("/student/my-classes", authenticate, extraClassController.getExtraClassesByStudentId);

// On-demand meeting creation: guarantees a live Zoom meeting exists for a session
// right when the admin (Start) or student (Join) needs it — backstop for the cron.
router.post("/:id/ensure-meeting", authenticate, extraClassController.ensureMeeting);

// Admin manual cleanup trigger
router.post("/trigger-clear-zoom-links", authenticate, extraClassController.triggerClearZoomLinks);

export default router;

