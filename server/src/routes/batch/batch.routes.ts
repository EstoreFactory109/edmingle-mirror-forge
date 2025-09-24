import express from "express";
import batchController from "@/controller/batch.controller";

const router=express.Router();

//Batch CRUD Operations
router.post("/create-batch",batchController.createBatch);
router.get("/batch-by-id",batchController.getBatchById);
router.put("/update-batch",batchController.updateBatch);
router.delete("/delete-batch",batchController.deleteBatch);
router.get("/all-batches",batchController.getAllBatches);
router.get("/batches-by-courseid",batchController.getBatchesByCourseId);


//Batch Schedule CRUD Operations
router.post("/create-batchschedule",batchController.createBatchSchedule);
router.get("/batchscheduled-by-id",batchController.getBatchScheduleById);
router.put("/update-batchschedule",batchController.updateBatchSchedule);
router.delete("/delete-batchschedule",batchController.deleteBatchSchedule);
router.get("/all-batchschedules",batchController.getAllBatchSchedules);
router.get("/all-batchschedule-by-batchid",batchController.getBatchSchedulesByBatchId);


//Batch Schedule CRUD Operations

export default router;