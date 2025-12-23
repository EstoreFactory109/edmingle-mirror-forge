import Profile from "@/models/Profile/profile.model";
import Batch from "@/models/Courses/batches.model";
import SubBatch from "@/models/Courses/subBatch.model";
import BatchSchedule from "@/models/Courses/batch_schedules";
import { ISubBatch } from "@/Types/Models.Types";
import serviceResponse from "@/utils/serviceResponse";
import logger from "@/utils/logger";
import mongoose from "mongoose";

class SubBatchRepository {

    async createSubBatch(userId: string, subBatch: ISubBatch) {
        try {
            const user = await Profile.findById(userId);
            if (!user) {
                logger.error("User not found");
                return new serviceResponse<null>(false, 404, "User not found", null);
            }
            if (user.role !== "admin") {
                logger.error("User is not an admin");
                return new serviceResponse<null>(false, 403, "User is not an admin", null);
            }

            // Validate that the batch exists
            if (!mongoose.Types.ObjectId.isValid(subBatch.batchId.toString())) {
                logger.error("Invalid batchId format");
                return new serviceResponse<null>(false, 400, "Invalid batchId format", null);
            }

            const batch = await Batch.findById(subBatch.batchId);
            if (!batch) {
                logger.error("Batch not found");
                return new serviceResponse<null>(false, 404, "Batch not found", null);
            }

            // Automatically fetch schedules from the batch
            const batchSchedules = await BatchSchedule.find({ batch_id: subBatch.batchId });
            if (batchSchedules && batchSchedules.length > 0) {
                subBatch.schedule = batchSchedules.map(schedule => schedule._id as any);
                logger.info(`Fetched ${batchSchedules.length} schedules from batch ${subBatch.batchId}`);
            } else {
                subBatch.schedule = [];
                logger.info(`No schedules found for batch ${subBatch.batchId}`);
            }

            // Validate student IDs if provided
            if (subBatch.studentId && subBatch.studentId.length > 0) {
                for (const studentId of subBatch.studentId) {
                    if (!mongoose.Types.ObjectId.isValid(studentId.toString())) {
                        logger.error(`Invalid studentId format: ${studentId}`);
                        return new serviceResponse<null>(false, 400, `Invalid studentId format: ${studentId}`, null);
                    }
                    const student = await Profile.findById(studentId);
                    if (!student) {
                        logger.error(`Student not found: ${studentId}`);
                        return new serviceResponse<null>(false, 404, `Student not found: ${studentId}`, null);
                    }
                }
            }

            const newSubBatch = await SubBatch.create(subBatch);
            if (!newSubBatch) {
                logger.error("SubBatch could not be created");
                return new serviceResponse<null>(false, 400, "SubBatch could not be created", null);
            }

            // Populate the created subBatch
            const populatedSubBatch = await SubBatch.findById(newSubBatch._id)
                .populate({
                    path: 'batchId',
                    select: 'title course_id zoom_join_url zoom_meeting_recording_url zoom_meeting_recording_password recordings',
                    populate: {
                        path: 'course_id',
                        select: 'title'
                    }
                })
                .populate('studentId', 'first_name last_name email phone')
                .populate({
                    path: 'schedule',
                    select: 'day_of_week start_time end_time emailforTheMeeting',
                    options: { sort: { day_of_week: 1 } }
                });

            if (!populatedSubBatch) {
                logger.error("SubBatch could not be populated after creation");
                return new serviceResponse<null>(false, 500, "SubBatch created but could not be retrieved", null);
            }

            return new serviceResponse<{ subBatch: ISubBatch }>(true, 200, "SubBatch created successfully", { subBatch: populatedSubBatch });
        } catch (error: any) {
            logger.error(`Error creating subBatch: ${error.message}`);
            return new serviceResponse<null>(false, 500, `Error creating subBatch: ${error.message}`, null);
        }
    }

    async getSubBatchById(id: string) {
        try {
            if (!mongoose.Types.ObjectId.isValid(id)) {
                logger.error("Invalid SubBatch ID format");
                return new serviceResponse<null>(false, 400, "Invalid SubBatch ID format", null);
            }

            const subBatch = await SubBatch.findById(id)
                .populate({
                    path: 'batchId',
                    select: 'title course_id zoom_join_url zoom_meeting_recording_url zoom_meeting_recording_password recordings',
                    populate: {
                        path: 'course_id',
                        select: 'title'
                    }
                })
                .populate('studentId', 'first_name last_name email phone')
                .populate({
                    path: 'schedule',
                    select: 'day_of_week start_time end_time emailforTheMeeting',
                    options: { sort: { day_of_week: 1 } }
                });
            
            if (!subBatch) {
                logger.error("SubBatch not found");
                return new serviceResponse<null>(false, 404, "SubBatch not found", null);
            }
            
            return new serviceResponse<{ subBatch: ISubBatch }>(true, 200, "SubBatch found successfully", { subBatch: subBatch });
        } catch (error: any) {
            logger.error(`Error fetching subBatch: ${error.message}`);
            return new serviceResponse<null>(false, 500, `Error fetching subBatch: ${error.message}`, null);
        }
    }

    async getAllSubBatches() {
        try {
            const subBatches = await SubBatch.find()
                .populate({
                    path: 'batchId',
                    select: 'title course_id zoom_join_url zoom_meeting_recording_url zoom_meeting_recording_password recordings',
                    populate: {
                        path: 'course_id',
                        select: 'title'
                    }
                })
                .populate('studentId', 'first_name last_name email phone')
                .populate({
                    path: 'schedule',
                    select: 'day_of_week start_time end_time emailforTheMeeting',
                    options: { sort: { day_of_week: 1 } }
                })
                .sort({ createdAt: -1 });
            
            return new serviceResponse<{ subBatches: ISubBatch[] }>(
                true, 
                200, 
                subBatches.length > 0 ? "SubBatches found successfully" : "No subBatches found", 
                { subBatches: subBatches }
            );
        } catch (error: any) {
            logger.error(`Error fetching subBatches: ${error.message}`);
            return new serviceResponse<null>(false, 500, `Error fetching subBatches: ${error.message}`, null);
        }
    }

    async getSubBatchesByBatchId(batchId: string) {
        try {
            if (!mongoose.Types.ObjectId.isValid(batchId)) {
                logger.error("Invalid batchId format");
                return new serviceResponse<null>(false, 400, "Invalid batchId format", null);
            }

            const subBatches = await SubBatch.find({ batchId: batchId })
                .populate({
                    path: 'batchId',
                    select: 'title course_id zoom_join_url zoom_meeting_recording_url zoom_meeting_recording_password recordings',
                    populate: {
                        path: 'course_id',
                        select: 'title'
                    }
                })
                .populate('studentId', 'first_name last_name email phone')
                .populate({
                    path: 'schedule',
                    select: 'day_of_week start_time end_time emailforTheMeeting',
                    options: { sort: { day_of_week: 1 } }
                })
                .sort({ createdAt: -1 });
            
            return new serviceResponse<{ subBatches: ISubBatch[] }>(
                true, 
                200, 
                subBatches.length > 0 ? "SubBatches found successfully" : "No subBatches found for this batch", 
                { subBatches: subBatches }
            );
        } catch (error: any) {
            logger.error(`Error fetching subBatches by batchId: ${error.message}`);
            return new serviceResponse<null>(false, 500, `Error fetching subBatches: ${error.message}`, null);
        }
    }

    async updateSubBatch(id: string, subBatch: Partial<ISubBatch>) {
        try {
            if (!mongoose.Types.ObjectId.isValid(id)) {
                logger.error("Invalid SubBatch ID format");
                return new serviceResponse<null>(false, 400, "Invalid SubBatch ID format", null);
            }

            // Validate batchId if provided and automatically fetch schedules
            if (subBatch.batchId) {
                if (!mongoose.Types.ObjectId.isValid(subBatch.batchId.toString())) {
                    logger.error("Invalid batchId format");
                    return new serviceResponse<null>(false, 400, "Invalid batchId format", null);
                }
                const batch = await Batch.findById(subBatch.batchId);
                if (!batch) {
                    logger.error("Batch not found");
                    return new serviceResponse<null>(false, 404, "Batch not found", null);
                }
                
                // Automatically fetch schedules from the batch when batchId is updated
                const batchSchedules = await BatchSchedule.find({ batch_id: subBatch.batchId });
                if (batchSchedules && batchSchedules.length > 0) {
                    subBatch.schedule = batchSchedules.map(schedule => schedule._id as any);
                    logger.info(`Fetched ${batchSchedules.length} schedules from batch ${subBatch.batchId} for update`);
                } else {
                    subBatch.schedule = [];
                    logger.info(`No schedules found for batch ${subBatch.batchId} during update`);
                }
            } else {
                // If batchId is not being updated, fetch schedules from existing batch
                const existingSubBatch = await SubBatch.findById(id);
                if (existingSubBatch && existingSubBatch.batchId) {
                    const batchSchedules = await BatchSchedule.find({ batch_id: existingSubBatch.batchId });
                    if (batchSchedules && batchSchedules.length > 0) {
                        subBatch.schedule = batchSchedules.map(schedule => schedule._id as any);
                        logger.info(`Refreshed ${batchSchedules.length} schedules from existing batch ${existingSubBatch.batchId}`);
                    }
                }
            }

            // Validate student IDs if provided
            if (subBatch.studentId && subBatch.studentId.length > 0) {
                for (const studentId of subBatch.studentId) {
                    if (!mongoose.Types.ObjectId.isValid(studentId.toString())) {
                        logger.error(`Invalid studentId format: ${studentId}`);
                        return new serviceResponse<null>(false, 400, `Invalid studentId format: ${studentId}`, null);
                    }
                    const student = await Profile.findById(studentId);
                    if (!student) {
                        logger.error(`Student not found: ${studentId}`);
                        return new serviceResponse<null>(false, 404, `Student not found: ${studentId}`, null);
                    }
                }
            }

            const updatedSubBatch = await SubBatch.findByIdAndUpdate(id, subBatch, { new: true })
                .populate({
                    path: 'batchId',
                    select: 'title course_id zoom_join_url zoom_meeting_recording_url zoom_meeting_recording_password recordings',
                    populate: {
                        path: 'course_id',
                        select: 'title'
                    }
                })
                .populate('studentId', 'first_name last_name email phone')
                .populate({
                    path: 'schedule',
                    select: 'day_of_week start_time end_time emailforTheMeeting',
                    options: { sort: { day_of_week: 1 } }
                });
            
            if (!updatedSubBatch) {
                logger.error("SubBatch could not be updated");
                return new serviceResponse<null>(false, 404, "SubBatch not found", null);
            }
            
            return new serviceResponse<{ subBatch: ISubBatch }>(true, 200, "SubBatch updated successfully", { subBatch: updatedSubBatch });
        } catch (error: any) {
            logger.error(`Error updating subBatch: ${error.message}`);
            return new serviceResponse<null>(false, 500, `Error updating subBatch: ${error.message}`, null);
        }
    }

    async deleteSubBatch(id: string) {
        try {
            if (!mongoose.Types.ObjectId.isValid(id)) {
                logger.error("Invalid SubBatch ID format");
                return new serviceResponse<null>(false, 400, "Invalid SubBatch ID format", null);
            }

            const deletedSubBatch = await SubBatch.findByIdAndDelete(id);
            if (!deletedSubBatch) {
                logger.error("SubBatch not found for deletion");
                return new serviceResponse<null>(false, 404, "SubBatch not found", null);
            }
            
            logger.info(`Successfully deleted subBatch ${id}`);
            return new serviceResponse<{ subBatch: ISubBatch }>(true, 200, "SubBatch deleted successfully", { subBatch: deletedSubBatch });
        } catch (error: any) {
            logger.error(`Error deleting subBatch: ${error.message}`);
            return new serviceResponse<null>(false, 500, `Error deleting subBatch: ${error.message}`, null);
        }
    }
}

export default new SubBatchRepository();

