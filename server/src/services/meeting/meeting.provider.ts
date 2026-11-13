import { ObjectId } from "mongoose";
import { env } from "@/config/configurations";
import logger from "@/utils/logger";
import serviceResponse from "@/utils/serviceResponse";
import ZoomService from "@/services/zoom/zoom.service";
import GoogleMeetService, { MeetRecordingNotReadyError } from "@/services/meet/meet.service";
import ZoomRepository from "@/repository/zoom/zoom.repository";
import ZoomMeeting from "@/models/Meeting/meeting.model";
import ExtraClassRepository from "@/repository/extraClass/extraClass.repository";
import { IZoomMeeting } from "@/Types/Models.Types";

/**
 * Single entry point the class automations use to create live-class meetings and
 * collect their recordings, so the crons don't care whether Zoom or Google Meet
 * is behind them.
 *
 * - Creation follows env.meetingProvider ("zoom" | "meet").
 * - Recording fetch follows the MEETING ID, not the env: Meet space names always
 *   start with "spaces/", Zoom ids are numeric. That way a Zoom meeting created
 *   before the switch still gets its recording fetched after it (and vice versa
 *   on rollback).
 *
 * Google Meet has no host/join split and no password, so for Meet the stored
 * `zoom_join_url` and `zoom_start_url` both hold the one meeting URL and the
 * password is empty. Field names are kept as-is for the first rollout so the
 * client and API contract don't change.
 */

export interface ExtraClassMeetingResult {
    meeting_id: string;
    password: string;
    join_url: string;
    start_url: string;
}

const isMeetId = (meetingId?: string | null): boolean => !!meetingId && meetingId.startsWith("spaces/");

class MeetingProvider {
    /** Provider new meetings are created with. */
    get provider(): "zoom" | "meet" {
        return env.meetingProvider === "meet" ? "meet" : "zoom";
    }

    // ---------------------------------------------------------------- creation

    /** Create a meeting for a batch class and write its links onto the Batch. */
    async createBatchMeeting(p: {
        startIso: string;
        durationMin: number;
        title: string;
        batchId: ObjectId;
        courseId: ObjectId;
        hostEmail: string;
    }) {
        if (this.provider === "zoom") {
            const token = await ZoomService.getAccessToken();
            if (!token?.success || !token.data?.access_token) {
                logger.error(`Failed to get Zoom access token for batch ${p.batchId}`);
                return new serviceResponse<null>(false, 500, "Failed to get Zoom access token", null);
            }
            return ZoomService.createZoomMeeting(
                token.data.access_token, p.startIso, p.durationMin, p.title, p.batchId, p.courseId, p.hostEmail
            );
        }

        try {
            const space = await GoogleMeetService.createSpace(p.hostEmail);
            const meetingData: Partial<IZoomMeeting> = {
                uuid: space.spaceName,
                batch_id: p.batchId,
                course_id: p.courseId,
                host_id: GoogleMeetService.hostFor(p.hostEmail),
                host_email: GoogleMeetService.hostFor(p.hostEmail), // the account that owns the space
                meeting_id: space.spaceName,
                meeting_url: space.meetingUri,
                meeting_start_url: space.meetingUri, // Meet has no separate host link
            };
            return await ZoomRepository.createZoomMeeting(p.batchId, meetingData);
        } catch (err: any) {
            logger.error(`Error creating Google Meet for batch ${p.batchId}: ${err.response?.data ? JSON.stringify(err.response.data) : err.message}`);
            return new serviceResponse<null>(false, 500, "Error creating Google Meet", null);
        }
    }

    /** Create a meeting for an extra class and write its links onto the ExtraClass. */
    async createExtraClassMeeting(p: {
        startIso: string;
        durationMin: number;
        title: string;
        extraClassId: ObjectId;
        hostEmail: string;
    }) {
        if (this.provider === "zoom") {
            const token = await ZoomService.getAccessToken();
            if (!token?.success || !token.data?.access_token) {
                logger.error(`Failed to get Zoom access token for extra class ${p.extraClassId}`);
                return new serviceResponse<null>(false, 500, "Failed to get Zoom access token", null);
            }
            return ZoomService.createZoomMeetingForExtraClass(
                token.data.access_token, p.startIso, p.durationMin, p.title, p.extraClassId, p.hostEmail
            );
        }

        try {
            const space = await GoogleMeetService.createSpace(p.hostEmail);
            const updateResult = await ExtraClassRepository.updateZoomMeetingDetails(p.extraClassId.toString(), {
                zoom_meeting_id: space.spaceName,
                zoom_join_url: space.meetingUri,
                zoom_start_url: space.meetingUri,
            });
            if (!updateResult?.success) {
                logger.error("Failed to update extra class with Google Meet details");
                return new serviceResponse<null>(false, 400, "Failed to update extra class with meeting details", null);
            }
            return new serviceResponse<ExtraClassMeetingResult>(true, 200, "Google Meet created successfully for extra class", {
                meeting_id: space.spaceName,
                password: "",
                join_url: space.meetingUri,
                start_url: space.meetingUri,
            });
        } catch (err: any) {
            logger.error(`Error creating Google Meet for extra class ${p.extraClassId}: ${err.response?.data ? JSON.stringify(err.response.data) : err.message}`);
            return new serviceResponse<null>(false, 500, "Error creating Google Meet for extra class", null);
        }
    }

    // -------------------------------------------------------------- recordings

    /** Fetch and store the recording for a batch's meeting. */
    async fetchBatchRecording(batch: { _id: any; zoom_meeting_id?: string | null }) {
        const meetingId = String(batch.zoom_meeting_id || "");
        const batchId = batch._id.toString();

        if (!isMeetId(meetingId)) {
            const token = await ZoomService.getAccessToken();
            if (!token?.success || !token.data?.access_token) {
                logger.error("Failed to get Zoom access token for recording fetch");
                return new serviceResponse<null>(false, 401, "Failed to get Zoom access token", null);
            }
            return ZoomService.getZoomMeetingRecordingLink(meetingId, token.data.access_token, batchId);
        }

        // The batch only stores the space name; the owning host is recorded on the ZoomMeeting row.
        // GOOGLE_MEET_HOST_EMAIL, when set, takes precedence inside the Meet service.
        const meeting = await ZoomMeeting.findOne({ meeting_id: meetingId }).select("host_email").lean();
        return this.fetchMeetRecording(meetingId, meeting?.host_email, (url) => ZoomRepository.addMeetingRecordingUrl(batchId, url));
    }

    /** Fetch and store the recording for an extra class's meeting. */
    async fetchExtraClassRecording(extraClass: { _id: any; zoom_meeting_id?: string | null; emailForTheMeeting?: string | null }) {
        const meetingId = String(extraClass.zoom_meeting_id || "");
        const extraClassId = extraClass._id.toString();

        if (!isMeetId(meetingId)) {
            const token = await ZoomService.getAccessToken();
            if (!token?.success || !token.data?.access_token) {
                logger.error("Failed to get Zoom access token for recording fetch");
                return new serviceResponse<null>(false, 401, "Failed to get Zoom access token", null);
            }
            return ZoomService.getZoomMeetingRecordingLinkForExtraClass(meetingId, token.data.access_token, extraClassId);
        }

        return this.fetchMeetRecording(meetingId, extraClass.emailForTheMeeting, (url) => ExtraClassRepository.addMeetingRecordingUrl(extraClassId, url));
    }

    private async fetchMeetRecording(
        spaceName: string,
        hostEmail: string | null | undefined,
        store: (url: string) => Promise<any>
    ) {
        try {
            const recording = await GoogleMeetService.getRecording(spaceName, hostEmail);
            // No password with Meet: access is via Drive link sharing.
            const stored = await store(recording.url);
            if (!stored?.success) {
                return new serviceResponse<null>(false, 400, "Failed to store recording url", null);
            }
            return stored;
        } catch (err: any) {
            if (err instanceof MeetRecordingNotReadyError) {
                // Same status the cron already treats as "normal, not recorded yet".
                return new serviceResponse<null>(false, 404, "No recordings found for this meeting", null);
            }
            if (/No Meet host account/.test(String(err.message))) {
                logger.error(`Meet recording for ${spaceName}: ${err.message}`);
                return new serviceResponse<null>(false, 400, "Host email for this meeting is unknown", null);
            }
            const status = err.response?.status;
            logger.error(`Error fetching Meet recording for ${spaceName}: ${err.response?.data ? JSON.stringify(err.response.data) : err.message}`);
            if (status === 401 || status === 403 || status === 404) {
                return new serviceResponse<null>(false, status, `Meet API error ${status}`, null);
            }
            return new serviceResponse<null>(false, 500, `Error fetching recording: ${err.message}`, null);
        }
    }
}

export default new MeetingProvider();
