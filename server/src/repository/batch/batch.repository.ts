import Profile from "@/models/Profile/profile.model";
import Batch from "@/models/Courses/batches.model";
import BatchSchedule from "@/models/Courses/batch_schedules";
import { IBatch } from "@/Types/Models.Types";
import { IBatchSchedule } from "@/Types/Models.Types";
import serviceResponse from "@/utils/serviceResponse";
import logger from "@/utils/logger";

class BatchRepository {
    async createBatch(userId:string,batch: IBatch) {

        const user = await Profile.findById(userId);
        if(!user){
            logger.error("User not found");
            return new serviceResponse<null>(false, 404, "User not found", null);
        }
        if(user.role !== "admin"){
            logger.error("User is not an admin");
            return new serviceResponse<null>(false, 403, "User is not an admin", null);
        }
        const newBatch = await Batch.create(batch);
        if (!newBatch) {
            logger.error("Batch could not be created");
            return new serviceResponse<null>(false, 400, "Batch could not be created", null);
        }
        return new serviceResponse<{ batch: IBatch }>(true, 200, "Batch created successfully", { batch: newBatch });
    }

    async createBatchSchedule(userId:string,batchSchedule: IBatchSchedule) {

        const user = await Profile.findById(userId);
        if(!user){
            logger.error("User not found");
            return new serviceResponse<null>(false, 404, "User not found", null);
        }
        if(user.role !== "admin"){
            logger.error("User is not an admin");
            return new serviceResponse<null>(false, 403, "User is not an admin", null);
        }
        const newBatchSchedule = await BatchSchedule.create(batchSchedule);
        if (!newBatchSchedule) {
            logger.error("Batch schedule could not be created");
            return new serviceResponse<null>(false, 400, "Batch schedule could not be created", null);
        }
        const batch = await Batch.findById(batchSchedule.batch_id);
        if(!batch){
            logger.error("Batch not found");
            return new serviceResponse<null>(false, 404, "Batch not found", null);
        }
        if (!batch.schedule) {
            batch.schedule = [];
        }
        batch.schedule.push(newBatchSchedule._id as any);
        await batch.save();
        return new serviceResponse<{ batchSchedule: IBatchSchedule }>(true, 200, "Batch schedule created successfully", { batchSchedule: newBatchSchedule });
    }

    async getBatchById(id: string) {
        const batch = await Batch.findById(id);
        if (!batch) {
            logger.error("Batch not found");
            return new serviceResponse<null>(false, 404, "Batch not found", null);
        }
        return new serviceResponse<{ batch: IBatch }>(true, 200, "Batch found successfully", { batch: batch });
    }

    async getBatchScheduleById(id: string) {
        const batchSchedule = await BatchSchedule.findById(id);
        if (!batchSchedule) {
            logger.error("Batch schedule not found");
            return new serviceResponse<null>(false, 404, "Batch schedule not found", null);
        }
        return new serviceResponse<{ batchSchedule: IBatchSchedule }>(true, 200, "Batch schedule found successfully", { batchSchedule: batchSchedule });
    }

    async getBatchByCourseId(courseId: string) {
        const batch = await Batch.find({ course_id: courseId });
        if (!batch || batch.length === 0) {
            logger.error("Batch not found");
            return new serviceResponse<null>(false, 404, "Batch not found", null);
        }
        return new serviceResponse<{ batch: IBatch[] }>(true, 200, "Batch found successfully", { batch: batch });
    }

    async getBatchScheduleByBatchId(batchId: string) {
        const batchSchedule = await BatchSchedule.find({ batch_id: batchId });
        if (!batchSchedule || batchSchedule.length === 0) {
            logger.error("Batch schedule not found");
            return new serviceResponse<null>(false, 404, "Batch schedule not found", null);
        }
        return new serviceResponse<{ batchSchedule: IBatchSchedule[] }>(true, 200, "Batch schedule found successfully", { batchSchedule: batchSchedule });
    }

    async updateBatch(id: string, batch: IBatch) {
        const updatedBatch = await Batch.findByIdAndUpdate(id, batch, { new: true });
        if (!updatedBatch) {
            logger.error("Batch could not be updated");
            return new serviceResponse<null>(false, 400, "Batch could not be updated", null);
        }
        return new serviceResponse<{ batch: IBatch }>(true, 200, "Batch updated successfully", { batch: updatedBatch });
    }

    async updateBatchSchedule(id: string, batchSchedule: IBatchSchedule) {
        const updatedBatchSchedule = await BatchSchedule.findByIdAndUpdate(id, batchSchedule, { new: true });
        if (!updatedBatchSchedule) {
            logger.error("Batch schedule could not be updated");
            return new serviceResponse<null>(false, 400, "Batch schedule could not be updated", null);
        }
        return new serviceResponse<{ batchSchedule: IBatchSchedule }>(true, 200, "Batch schedule updated successfully", { batchSchedule: updatedBatchSchedule });
    }

    async deleteBatch(id: string) {
        const deletedBatch = await Batch.findByIdAndDelete(id);
        if (!deletedBatch) {
            logger.error("Batch could not be deleted");
            return new serviceResponse<null>(false, 400, "Batch could not be deleted", null);
        }
        return new serviceResponse<{ batch: IBatch }>(true, 200, "Batch deleted successfully", { batch: deletedBatch });
    }

    async deleteBatchSchedule(id: string) {
        const deletedBatchSchedule = await BatchSchedule.findByIdAndDelete(id);
        if (!deletedBatchSchedule) {
            logger.error("Batch schedule could not be deleted");
            return new serviceResponse<null>(false, 400, "Batch schedule could not be deleted", null);
        }
        return new serviceResponse<{ batchSchedule: IBatchSchedule }>(true, 200, "Batch schedule deleted successfully", { batchSchedule: deletedBatchSchedule });
    }

    async getAllBatches() {
        const batches = await Batch.find();
        if (!batches || batches.length === 0) {
            logger.error("Batches not found");
            return new serviceResponse<null>(false, 404, "Batches not found", null);
        }
        return new serviceResponse<{ batches: IBatch[] }>(true, 200, "Batches found successfully", { batches: batches });
    }

    async getAllBatchSchedules() {
        const batchSchedules = await BatchSchedule.find();
        if (!batchSchedules || batchSchedules.length === 0) {
            logger.error("Batch schedules not found");
            return new serviceResponse<null>(false, 404, "Batch schedules not found", null);
        }
        return new serviceResponse<{ batchSchedules: IBatchSchedule[] }>(true, 200, "Batch schedules found successfully", { batchSchedules: batchSchedules });
    }

    async getAllBatchesByCourseId(courseId: string) {
        const batches = await Batch.find({ course_id: courseId });
        if (!batches || batches.length === 0) {
            logger.error("Batches not found");
            return new serviceResponse<null>(false, 404, "Batches not found", null);
        }
        return new serviceResponse<{ batches: IBatch[] }>(true, 200, "Batches found successfully", { batches: batches });
    }

    async getAllBatchSchedulesByBatchId(batchId: string) {
        const batchSchedules = await BatchSchedule.find({batch_id:batchId});
        if(!batchSchedules || batchSchedules.length === 0){
            logger.error("Batch schedules not found");
            return new serviceResponse<null>(false, 404, "Batch schedules not found", null);
        }
        return new serviceResponse<{ batchSchedules: IBatchSchedule[] }>(true, 200, "Batch schedules found successfully", { batchSchedules: batchSchedules });
    }

}

export default new BatchRepository();