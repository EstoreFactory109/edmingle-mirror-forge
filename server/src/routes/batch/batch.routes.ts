import express from "express";
import batchController from "@/controller/batch.controller";
import subBatchController from "@/controller/subBatch.controller";
import authenticate from "@/middleware/auth/auth.middleware";
import requireRole from "@/middleware/auth/requireRole.middleware";

const router=express.Router();

// Batch mutations are staff-only. They take whole documents (update-batch
// replaces the entire `students` roster), so an authenticated-only guard let any
// student rewrite any batch. Students change their own time slot through
// /join-batch below, which is scoped to the caller.
const staffOnly = requireRole('admin', 'trainer');

//Batch CRUD Operations
router.post("/create-batch",authenticate,staffOnly,batchController.createBatch);
router.get("/batch-by-id/:id",batchController.getBatchById);
router.put("/update-batch/:id",authenticate,staffOnly,batchController.updateBatch);
router.delete("/delete-batch/:id",authenticate,staffOnly,batchController.deleteBatch);
router.get("/all-batches",batchController.getAllBatches);
router.get("/batches-by-courseid/:courseId",batchController.getBatchesByCourseId);

// Student self-service: put the caller on this batch's roster (time-slot pick).
router.post("/join-batch/:batchId",authenticate,batchController.joinBatch);
router.get("/available-students/:courseId",authenticate,batchController.getAvailableStudentsForCourse);
router.get("/all-students-by-course/:courseId",authenticate,batchController.getAllStudentsByCourse);


//Batch Schedule CRUD Operations
router.post("/create-batchschedule",authenticate,batchController.createBatchSchedule);
router.get("/batchscheduled-by-id/:id",authenticate,batchController.getBatchScheduleById);
router.put("/update-batchschedule/:id",authenticate,batchController.updateBatchSchedule);
router.delete("/delete-batchschedule/:id",authenticate,batchController.deleteBatchSchedule);
router.get("/all-batchschedules",authenticate,batchController.getAllBatchSchedules);
router.get("/all-batchschedule-by-batchid/:batchId",batchController.getBatchSchedulesByBatchId);

// Student-specific batch endpoints
router.get("/student/schedules", authenticate, batchController.getStudentSchedules);
router.get("/student/upcoming-meetings", authenticate, batchController.getUpcomingMeetingsForStudent);

// Today's schedules endpoint
router.get("/today-schedules", authenticate, batchController.getTodaySchedules);

// Manual automation trigger (admin only)
router.post("/trigger-automation", authenticate, batchController.triggerAutomation);

// Manual Zoom links cleanup trigger (admin only)
router.post("/trigger-clear-zoom-links", authenticate, batchController.triggerClearZoomLinks);

// TEST: Get conflicting batches (no auth required)
router.get("/conflicting-batches", batchController.getConflictingBatches);

// TEMPORARY: Update emails for all batches and schedules (no auth required)
router.post("/update-emails", batchController.updateEmailsForBatchesAndSchedules);

// Get automation status (admin only)
router.get("/automation-status", authenticate, batchController.getAutomationStatus);

// Manual recording fetch endpoints (admin only)
router.get("/finished-meetings", authenticate, batchController.getFinishedMeetingsWithoutRecordings);
router.post("/fetch-recording/:batchId", authenticate, batchController.manuallyFetchRecording);

// SubBatch CRUD Operations
router.post("/create-subbatch", authenticate, subBatchController.createSubBatch);
router.get("/subbatch-by-id/:id", subBatchController.getSubBatchById);
router.put("/update-subbatch/:id", authenticate, subBatchController.updateSubBatch);
router.delete("/delete-subbatch/:id", authenticate, subBatchController.deleteSubBatch);
router.get("/all-subbatches", subBatchController.getAllSubBatches);
router.get("/subbatches-by-batchid/:batchId", subBatchController.getSubBatchesByBatchId);

export default router;