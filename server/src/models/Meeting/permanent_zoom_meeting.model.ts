import { IPermanentZoomMeeting } from "@/Types/Models.Types";
import { model, Schema } from "mongoose";

const permanentZoomMeetingSettingsSchema = new Schema(
    {
        join_before_host: { type: Boolean, required: true },
        mute_upon_entry: { type: Boolean, required: true },
        waiting_room: { type: Boolean, required: true },
        private_meeting: { type: Boolean, required: true },
        auto_recording: {
            type: String,
            enum: ["none", "local", "cloud"],
            required: true,
        },
    },
    { _id: false }
);

const permanentZoomMeetingSchema: Schema<IPermanentZoomMeeting> = new Schema(
    {
        uuid: {
            type: String,
            required: true,
            unique: true,
            trim: true,
        },
        meeting_id: {
            type: String,
            required: true,
            unique: true,
            trim: true,
        },
        host_id: {
            type: String,
            required: true,
            trim: true,
        },
        host_email: {
            type: String,
            required: true,
            trim: true,
            lowercase: true,
        },
        topic: {
            type: String,
            required: true,
            trim: true,
        },
        /** Zoom meeting type — 3 = recurring with no fixed time (permanent room). */
        type: {
            type: Number,
            required: true,
            default: 3,
        },
        status: {
            type: String,
            trim: true,
        },
        timezone: {
            type: String,
            required: true,
            default: "Asia/Kolkata",
        },
        agenda: {
            type: String,
            trim: true,
        },
        join_url: {
            type: String,
            required: true,
            trim: true,
        },
        start_url: {
            type: String,
            required: true,
            trim: true,
        },
        // Google Meet rooms have no password.
        password: {
            type: String,
            required: false,
            trim: true,
        },
        encrypted_password: {
            type: String,
            trim: true,
        },
        settings: {
            type: permanentZoomMeetingSettingsSchema,
            required: true,
        },
        zoom_created_at: {
            type: Date,
            required: true,
        },
        is_active: {
            type: Boolean,
            required: true,
            default: true,
        },
    },
    {
        timestamps: true,
        collection: "permanent_zoom_meetings",
    }
);

permanentZoomMeetingSchema.index({ host_email: 1, is_active: 1 });
permanentZoomMeetingSchema.index({ topic: 1 });

export default model<IPermanentZoomMeeting>(
    "PermanentZoomMeeting",
    permanentZoomMeetingSchema
);
