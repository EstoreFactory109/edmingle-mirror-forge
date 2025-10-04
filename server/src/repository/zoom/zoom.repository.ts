import { IZoomMeeting } from "@/Types/Models.Types";
import Attendance from '@/models/Meeting/attendence.model';
import ZoomMeeting from "@/models/Meeting/meeting.model";
import serviceResponse from "@/utils/serviceResponse";
import Batch from "@/models/Courses/batches.model";
import logger from "@/utils/logger";
import { IAttendance } from "@/Types/Models.Types";
import {IAttendanceParent} from "@/Types/Models.Types";


class ZoomRepository{
    async createZoomMeeting (batchId:string, zoomMeeting:IZoomMeeting) {
        const newZoomMeeting = await ZoomMeeting.create(zoomMeeting);
        if(!newZoomMeeting){
            logger.error("Zoom meeting could not be created");
            return new serviceResponse<null>(false, 400, "Zoom meeting could not be created", null);
        }
        const batch = await Batch.findById(batchId);
        if(!batch){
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

    async getZoomMeeting (batchId:string) {
        const zoomMeeting = await ZoomMeeting.findOne({ batch_id: batchId });
        if(!zoomMeeting){
            logger.error("Zoom meeting not found");
            return new serviceResponse<null>(false, 404, "Zoom meeting not found", null);
        }
        return new serviceResponse<{ zoomMeeting: IZoomMeeting }>(true, 200, "Zoom meeting found successfully", { zoomMeeting: zoomMeeting });
    }

    async getAllMettingsData(){
        const zoomMeetings = await ZoomMeeting.find();
        if(!zoomMeetings){
            logger.error("Zoom meetings not found");
            return new serviceResponse<null>(false, 404, "Zoom meetings not found", null);
        }
        return new serviceResponse<{ zoomMeetings: IZoomMeeting[] }>(true, 200, "Zoom meetings found successfully", { zoomMeetings: zoomMeetings });
    }

    async updateZoomMeeting (batchId:string, zoomMeeting:IZoomMeeting) {
        const updatedZoomMeeting = await ZoomMeeting.findByIdAndUpdate(batchId, zoomMeeting, { new: true });
        if(!updatedZoomMeeting){
            logger.error("Zoom meeting could not be updated");
            return new serviceResponse<null>(false, 400, "Zoom meeting could not be updated", null);
        }
        const batch = await Batch.findById(batchId);
        if(!batch){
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

    async createAttendance(batch_id:string, attendance:IAttendance[]){
        const newAttendance = {
            batch_id:batch_id,
            attendance_date:new Date(),
            attendance:attendance
        }
        const createdAttendance = await Attendance.create(newAttendance);
        if(!createdAttendance){
            logger.error("Attendance could not be created");
            return new serviceResponse<null>(false, 400, "Attendance could not be created", null);
        }
        return new serviceResponse<{ attendance: IAttendanceParent }>(true, 200, "Attendance created successfully", { attendance: createdAttendance });
    }
}

export default new ZoomRepository();