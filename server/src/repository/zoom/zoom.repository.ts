import { IBatch, IZoomMeeting } from "@/Types/Models.Types";
import Attendance from '@/models/Meeting/attendence.model';
import ZoomMeeting from "@/models/Meeting/meeting.model";
import serviceResponse from "@/utils/serviceResponse";
import Batch from "@/models/Courses/batches.model";
import logger from "@/utils/logger";
import { IAttendance } from "@/Types/Models.Types";
import { IAttendanceParent } from "@/Types/Models.Types";
import { ObjectId } from "mongoose";



class ZoomRepository {
    async createZoomMeeting(batchId: ObjectId, zoomMeeting: Partial<IZoomMeeting>) {
        const newZoomMeeting = await ZoomMeeting.create(zoomMeeting);
        if (!newZoomMeeting) {
            logger.error("Zoom meeting could not be created");
            return new serviceResponse<null>(false, 400, "Zoom meeting could not be created", null);
        }
        const batch = await Batch.findById(batchId);
        if (!batch) {
            logger.error("Batch not found");
            return new serviceResponse<null>(false, 404, "Batch not found", null);
        }
        batch.zoom_meeting_id = newZoomMeeting.meeting_id;
        batch.zoom_meeting_password = newZoomMeeting.meeting_password;
        batch.zoom_join_url = newZoomMeeting.meeting_url;
        batch.zoom_start_url = newZoomMeeting.meeting_start_url;
        await batch.save();
        return new serviceResponse<{ zoomMeeting: IZoomMeeting }>(true, 200, "Zoom meeting created successfully", { zoomMeeting: newZoomMeeting });
    }

    async getZoomMeeting(batchId: string) {



        const zoomMeeting = await ZoomMeeting.findOne({ batch_id: batchId });
        if (!zoomMeeting) {
            logger.error("Zoom meeting not found");
            return new serviceResponse<null>(false, 404, "Zoom meeting not found", null);
        }
        return new serviceResponse<{ zoomMeeting: IZoomMeeting }>(true, 200, "Zoom meeting found successfully", { zoomMeeting: zoomMeeting });
    }

    async getAllMettingsData() {

        const startOfYesterday = new Date();
        startOfYesterday.setHours(0, 0, 0, 0); // Start of 5th October
        startOfYesterday.setDate(startOfYesterday.getDate() - 1);

        const endOfYesterday = new Date(startOfYesterday);
        endOfYesterday.setHours(23, 59, 59, 999);

        const zoomMeetings = await ZoomMeeting.find(
            {
                createdAt: {
                  $gte: startOfYesterday, // 5th October 00:00:00
                  $lte: endOfYesterday    // 5th October 23:59:59
                }
              }
        );
        if (!zoomMeetings) {
            logger.error("Zoom meetings not found");
            return new serviceResponse<null>(false, 404, "Zoom meetings not found", null);
        }
        return new serviceResponse<{ zoomMeetings: IZoomMeeting[] }>(true, 200, "Zoom meetings found successfully", { zoomMeetings: zoomMeetings });
    }

    async updateZoomMeeting(batchId: string, zoomMeeting: IZoomMeeting) {
        const updatedZoomMeeting = await ZoomMeeting.findByIdAndUpdate(batchId, zoomMeeting, { new: true });
        if (!updatedZoomMeeting) {
            logger.error("Zoom meeting could not be updated");
            return new serviceResponse<null>(false, 400, "Zoom meeting could not be updated", null);
        }
        const batch = await Batch.findById(batchId);
        if (!batch) {
            logger.error("Batch not found");
            return new serviceResponse<null>(false, 404, "Batch not found", null);
        }
        batch.zoom_meeting_id = updatedZoomMeeting.meeting_id;
        batch.zoom_meeting_password = updatedZoomMeeting.meeting_password;
        batch.zoom_join_url = updatedZoomMeeting.meeting_url;
        batch.zoom_start_url = updatedZoomMeeting.meeting_start_url;
        await batch.save();
        return new serviceResponse<{ zoomMeeting: IZoomMeeting }>(true, 200, "Zoom meeting updated successfully", { zoomMeeting: updatedZoomMeeting });
    }

    async createAttendance(batch_id: string, attendance: IAttendance[]) {
        const newAttendance = {
            batch_id: batch_id,
            attendance_date: new Date(),
            attendance: attendance
        }
        const createdAttendance = await Attendance.create(newAttendance);
        if (!createdAttendance) {
            logger.error("Attendance could not be created");
            return new serviceResponse<null>(false, 400, "Attendance could not be created", null);
        }
        return new serviceResponse<{ attendance: IAttendanceParent }>(true, 200, "Attendance created successfully", { attendance: createdAttendance });
    }

    async addMeetingRecordingUrl(batch_id: string, recording_url: string, recording_password?: string) {
        logger.info(`Attempting to add recording URL to batch ${batch_id}: ${recording_url}`);
        
        const batch = await Batch.findById(batch_id);
        if (!batch) {
            logger.error(`Batch not found with ID: ${batch_id}`);
            return new serviceResponse<null>(false, 404, "Batch not found", null);
        }

        logger.info(`Found batch: ${batch._id}, current recording URL: ${batch.zoom_meeting_recording_url}`);
        
        batch.zoom_meeting_recording_url = recording_url;
        if (recording_password) {
            batch.zoom_meeting_recording_password = recording_password;
        }
        const savedBatch = await batch.save();
        
        logger.info(`Successfully saved batch ${batch_id} with recording URL: ${savedBatch.zoom_meeting_recording_url}`);
        
        return new serviceResponse<{ batch: IBatch }>(true, 200, "Meeting recording url added successfully", { batch: savedBatch });
    }
}

export default new ZoomRepository();