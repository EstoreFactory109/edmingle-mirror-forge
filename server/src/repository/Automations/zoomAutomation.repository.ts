import Batch from '@/models/Courses/batches.model';
import BatchSchedule from '@/models/Courses/batch_schedules';
import serviceResponse from '@/utils/serviceResponse';
import logger from '@/utils/logger';
import { ObjectId } from 'mongoose';

class ZoomAutomationRepository {
    /**
     * Get all active batches with their schedules
     */
    async getActiveBatchesWithSchedules() {
        try {
            const now = new Date();
            const batches = await Batch.find({
                start_date: { $lte: now },
                end_date: { $gte: now }
            }).populate('schedule');

            return new serviceResponse<any[]>(true, 200, "Active batches retrieved successfully", batches);
        } catch (error) {
            logger.error(`Error getting active batches: ${error}`);
            return new serviceResponse<null>(false, 500, "Error getting active batches", null);
        }
    }

    /**
     * Get batch schedules for a specific day and time range
     */
    async getSchedulesForTimeRange(dayOfWeek: number, startTime: string, endTime: string) {
        try {
            const schedules = await BatchSchedule.find({
                day_of_week: dayOfWeek,
                start_time: { $gte: startTime, $lte: endTime }
            }).populate('batch_id');

            return new serviceResponse<any[]>(true, 200, "Schedules retrieved successfully", schedules);
        } catch (error) {
            logger.error(`Error getting schedules for time range: ${error}`);
            return new serviceResponse<null>(false, 500, "Error getting schedules for time range", null);
        }
    }

    /**
     * Get completed schedules for recording fetch
     */
    async getCompletedSchedulesForRecording(dayOfWeek: number, endTime: string) {
        try {
            const schedules = await BatchSchedule.find({
                day_of_week: dayOfWeek,
                end_time: { $lte: endTime }
            }).populate('batch_id');

            return new serviceResponse<any[]>(true, 200, "Completed schedules retrieved successfully", schedules);
        } catch (error) {
            logger.error(`Error getting completed schedules: ${error}`);
            return new serviceResponse<null>(false, 500, "Error getting completed schedules", null);
        }
    }

    /**
     * Update batch with Zoom meeting information
     */
    async updateBatchWithZoomMeeting(batchId: string, zoomData: {
        zoom_meeting_id?: string;
        zoom_meeting_password?: string;
        zoom_join_url?: string;
        zoom_start_url?: string;
        zoom_meeting_recording_url?: string;
    }) {
        try {
            const batch = await Batch.findByIdAndUpdate(
                batchId,
                { $set: zoomData },
                { new: true }
            );

            if (!batch) {
                logger.error(`Batch with ID ${batchId} not found`);
                return new serviceResponse<null>(false, 404, "Batch not found", null);
            }

            return new serviceResponse<any>(true, 200, "Batch updated successfully", batch);
        } catch (error) {
            logger.error(`Error updating batch with Zoom data: ${error}`);
            return new serviceResponse<null>(false, 500, "Error updating batch", null);
        }
    }

    /**
     * Check if batch already has a Zoom meeting
     */
    async batchHasZoomMeeting(batchId: string) {
        try {
            const batch = await Batch.findById(batchId).select('zoom_meeting_id');
            return batch?.zoom_meeting_id ? true : false;
        } catch (error) {
            logger.error(`Error checking batch Zoom meeting: ${error}`);
            return false;
        }
    }

    /**
     * Check if batch already has a recording URL (legacy check)
     * Note: With the new recordings array, this is less relevant as we add to array
     */
    async batchHasRecording(batchId: string) {
        try {
            const batch = await Batch.findById(batchId).select('recordings zoom_meeting_recording_url');
            // Check both new array and legacy field
            const hasRecordingsArray = batch?.recordings && batch.recordings.length > 0;
            const hasLegacyRecording = batch?.zoom_meeting_recording_url ? true : false;
            return hasRecordingsArray || hasLegacyRecording;
        } catch (error) {
            logger.error(`Error checking batch recording: ${error}`);
            return false;
        }
    }

    /**
     * Get count of recordings for a batch
     */
    async getRecordingsCount(batchId: string): Promise<number> {
        try {
            const batch = await Batch.findById(batchId).select('recordings zoom_meeting_recording_url');
            if (batch?.recordings && batch.recordings.length > 0) {
                return batch.recordings.length;
            } else if (batch?.zoom_meeting_recording_url) {
                return 1; // Legacy support
            }
            return 0;
        } catch (error) {
            logger.error(`Error getting recordings count: ${error}`);
            return 0;
        }
    }
}

export default new ZoomAutomationRepository();
