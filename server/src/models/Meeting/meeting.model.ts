import { IZoomMeeting } from "@/Types/Models.Types";
import { model, Schema } from "mongoose";

const zoomMeetingSchema: Schema<IZoomMeeting> = new Schema({
    uuid:{
        type: String,
        required: true,
    },
    batch_id:{
        type: Schema.Types.ObjectId,
        required: true,
        ref: "Batch",
    },
    course_id:{
        type: Schema.Types.ObjectId,
        required: true,
        ref: "Course",
    },
    host_id:{
        type: String,
        required: true,
    },
    host_email:{
        type: String,
        required: true,
    },
    meeting_id:{
        type: String,
        required: true,
    },
    // Google Meet has no meeting password, so this is optional.
    meeting_password:{
        type: String,
        required: false,
    },
    meeting_url:{
        type: String,
        required: true,
    },
    meeting_start_url:{
        type: String,
        required: true,
    },
});

export default model<IZoomMeeting>("ZoomMeeting", zoomMeetingSchema);