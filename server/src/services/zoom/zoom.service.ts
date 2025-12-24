import 'dotenv/config'
import { env } from "@/config/configurations";
import axios from "axios";
import serviceResponse from "@/utils/serviceResponse";
import base64 from "base-64";
import { IAttendance } from "@/Types/Models.Types";
import logger from "@/utils/logger";
import ZoomRepository from "@/repository/zoom/zoom.repository";
import { IZoomMeeting } from "@/Types/Models.Types";
import { ObjectId } from 'mongoose';


export class ZoomService {

  static createheader = () => {
    return {
      Authorization: `Basic ${base64.encode(
        `${env.zoomClientId}:${env.zoomClientSecret}`
      )}`,
      "Content-Type": "application/json",
    };
  }

  async getAccessToken() {
    try {
      const response = await axios.post(
        `${env.zoomAuthUri}?grant_type=account_credentials&account_id=${env.zoomAccountId}`,
        {}, // empty body
        {
          headers: ZoomService.createheader(),
        }
      );

      return new serviceResponse<{ access_token: string }>(true, 200, "Access token fetched successfully", { access_token: response.data.access_token });
    } catch (err: any) {
      console.error("Error fetching token:", err.response?.data || err.message);
      return new serviceResponse<null>(false, 500, "Failed to get Zoom access token", null);
    }
  }

  async createZoomMeeting(access_token: string, time: string, duration: number, title: string, batch_id: ObjectId, course_id: ObjectId,email:string) {
    try {
      const response = await axios.post(
        `${env.zoomBaseUri}/v2/users/${email}/meetings`,
        {
          topic: title,
          type: 2,
          start_time: time,
          duration: duration,
          timezone: "Asia/Kolkata",
          settings: {
            allow_multiple_devices: true,
            encryption_type: "enhanced_encryption",
            focus_mode: true,
            join_before_host: false,
            mute_upon_entry: true,
            participant_video: true,
            private_meeting: true,
            waiting_room: false,
            watermark: false,
            continuous_meeting_chat: {
              enable: true,
            },
            auto_recording: "cloud",
          },
        },
        {
          headers: {
            Authorization: `Bearer ${access_token}`,
            "Content-Type": "application/json",
          }
        }
      )

      // Log the Zoom API response for debugging
      logger.info(`Zoom API Response - Join URL: ${response.data.join_url}, Start URL: ${response.data.start_url}`);
      
      // Validate that we have different URLs
      if (response.data.join_url === response.data.start_url) {
        logger.warn(`Warning: Zoom API returned same URL for join_url and start_url: ${response.data.join_url}`);
      }

      // Validate auto-recording setting was applied
      const returnedSettings = response.data.settings;
      if (returnedSettings) {
        const actualAutoRecording = returnedSettings.auto_recording;
        logger.info(`Zoom meeting created with auto_recording setting: ${actualAutoRecording}`);
        
        if (actualAutoRecording !== "cloud" && actualAutoRecording !== "local") {
          logger.warn(`WARNING: Auto-recording not properly set! Requested: "cloud", Got: "${actualAutoRecording || 'none'}"`);
          logger.warn(`This may indicate the Zoom account doesn't have cloud recording enabled or account settings override meeting settings.`);
          logger.warn(`Meeting ID: ${response.data.id}, Host Email: ${response.data.host_email}`);
        } else if (actualAutoRecording === "cloud") {
          logger.info(`✓ Auto-recording confirmed: Cloud recording is enabled for meeting ${response.data.id}`);
        }
      } else {
        logger.warn(`WARNING: Zoom API response does not include settings object. Cannot verify auto-recording was applied.`);
      }
      
      // Create meeting data with proper logging
      const meetingData: Partial<IZoomMeeting> = {
        uuid: response.data.uuid,
        batch_id: batch_id, // references batches.id
        course_id: course_id, // references courses.id
        host_id: response.data.host_id,
        host_email: response.data.host_email,
        meeting_id: response.data.id,
        meeting_password: response.data.password,
        meeting_url: response.data.join_url,
        meeting_start_url: response.data.start_url,
      }
      
      // Log the exact mapping
      logger.info(`Meeting data mapping:`);
      logger.info(`  response.data.join_url -> meetingData.meeting_url: ${response.data.join_url}`);
      logger.info(`  response.data.start_url -> meetingData.meeting_start_url: ${response.data.start_url}`);
      logger.info(`  meetingData object: ${JSON.stringify(meetingData, null, 2)}`)

      const zoomMeeting = await ZoomRepository.createZoomMeeting(batch_id, meetingData);

      if (!zoomMeeting?.success) {
        logger.error("Failed to create zoom meeting");
        return new serviceResponse<null>(false, 400, "Failed to create zoom meeting", null);
      }

      return zoomMeeting;
    } catch (err: any) {
      logger.error(`Error creating zoom meeting: ${err.response?.data || err.message}`);
      
      // Check for specific errors related to recording settings
      if (err.response?.data) {
        const errorData = err.response.data;
        if (errorData.code === 300 || errorData.message?.toLowerCase().includes('recording')) {
          logger.error(`Zoom API error related to recording settings: ${JSON.stringify(errorData)}`);
          logger.error(`This may indicate the account doesn't have cloud recording enabled or lacks permissions.`);
        }
      }
      
      return new serviceResponse<null>(false, 500, "Error creating zoom meeting", null);
    }
  }

  async getAttendanceData(uuid: string, batch_id: string) {
    
    const BASE_URI = `${env.zoomBaseUri}/v2/meetings/${uuid}/participants`;
    let next_page_token = "";
    let allParticipantsAttendance: IAttendance[] = [];
    let page_number = 1;
    const LIMIT_PER_PAGE = 100;
    try {
      do {
        const uri = next_page_token ? `${BASE_URI}?page_size=${LIMIT_PER_PAGE}&next_page_token=${next_page_token}` : `${BASE_URI}?page_size=${LIMIT_PER_PAGE}`;
        const response = await axios.get(uri);
        if (!response.data) {
          logger.error("Failed to fetch attendance data");
          return new serviceResponse<null>(false, 400, "Failed to fetch attendance data", null);
        }
        allParticipantsAttendance.push(...response.data.participants.map((participant: any) => ({
          user_id: participant.user_id,
          name: participant.name,
          user_email: participant.email,
          join_time: participant.join_time,
          leave_time: participant.leave_time,
          duration: participant.duration,
          failover: participant.failover,
          status: participant.status,
        })));
        page_number++;
        next_page_token = response.data.next_page_token;

        const attendance = await ZoomRepository.createAttendance(batch_id, allParticipantsAttendance);
        if (!attendance?.success) {
          logger.error("Failed to create attendance");
          return new serviceResponse<null>(false, 400, "Failed to create attendance", null);
        }
        return attendance;

      } while (next_page_token)
    } catch (error) {
      const err = error as Error;
      logger.error(`Error fetching attendance data: ${err.message}`);
      return new serviceResponse<null>(false, 500, "Error fetching attendance data", null);
    }
  }

  async getZoomMeetingRecordingLink(meeting_id: string, access_token: string, batch_id: string) {
    try {
      logger.info(`Fetching recording for meeting ${meeting_id}, batch ${batch_id}`);
      
      const response = await axios.get(`${env.zoomBaseUri}/v2/meetings/${meeting_id}/recordings`, {
        headers: {
          Authorization: `Bearer ${access_token}`,
          "Content-Type": "application/json",
        }
      });

      logger.info(`Zoom API response for meeting ${meeting_id}: ${JSON.stringify(response.data, null, 2)}`);

      // Check if recordings exist
      if (!response.data || !response.data.recording_files || response.data.recording_files.length === 0) {
        logger.warn(`No recordings found for meeting ${meeting_id}`);
        return new serviceResponse<null>(false, 404, "No recordings found for this meeting", null);
      }

      // Use the top-level share_url from the response (not from individual recording files)
      const shareUrl = response.data.share_url;
      const password = response.data.password || response.data.recording_play_passcode;
      
      if (!shareUrl) {
        logger.error(`Recording file found but no share_url for meeting ${meeting_id}`);
        return new serviceResponse<null>(false, 400, "Recording file found but no share URL available", null);
      }

      logger.info(`Found recording URL for meeting ${meeting_id}: ${shareUrl}`);

      const addRecordingUrlToBatch = await ZoomRepository.addMeetingRecordingUrl(
        batch_id, 
        shareUrl, 
        password
      );
      
      if (!addRecordingUrlToBatch?.success) {
        logger.error("Failed to add recording url to batch");
        return new serviceResponse<null>(false, 400, "Failed to add recording url to batch", null);
      }
      
      logger.info(`Successfully added recording URL to batch ${batch_id}`);
      return addRecordingUrlToBatch;
    } catch (error: any) {
      logger.error(`Error fetching recording for meeting ${meeting_id}: ${error.message}`);
      
      if (error.response) {
        logger.error(`Zoom API error response: ${JSON.stringify(error.response.data)}`);
        
        // Handle specific Zoom API errors
        if (error.response.status === 404) {
          return new serviceResponse<null>(false, 404, "Meeting not found or no recordings available", null);
        } else if (error.response.status === 401) {
          return new serviceResponse<null>(false, 401, "Invalid access token", null);
        } else if (error.response.status === 403) {
          return new serviceResponse<null>(false, 403, "Insufficient permissions to access recordings", null);
        }
      }
      
      return new serviceResponse<null>(false, 500, `Error fetching recording: ${error.message}`, null);
    }
  }

  /**
   * Create a Zoom meeting specifically for Extra Class (one-time, not recurring)
   */
  async createZoomMeetingForExtraClass(access_token: string, time: string, duration: number, title: string, extraClassId: ObjectId, email: string) {
    try {
      const response = await axios.post(
        `${env.zoomBaseUri}/v2/users/${email}/meetings`,
        {
          topic: title,
          type: 2, // Scheduled meeting (not recurring)
          start_time: time,
          duration: duration,
          timezone: "Asia/Kolkata",
          settings: {
            allow_multiple_devices: true,
            encryption_type: "enhanced_encryption",
            focus_mode: true,
            join_before_host: false,
            mute_upon_entry: true,
            participant_video: true,
            private_meeting: true,
            waiting_room: false,
            watermark: false,
            continuous_meeting_chat: {
              enable: true,
            },
            auto_recording: "cloud",
          },
        },
        {
          headers: {
            Authorization: `Bearer ${access_token}`,
            "Content-Type": "application/json",
          }
        }
      );

      logger.info(`Zoom API Response for Extra Class - Join URL: ${response.data.join_url}, Start URL: ${response.data.start_url}`);
      
      // Import ExtraClassRepository dynamically to avoid circular imports
      const ExtraClassRepository = (await import('@/repository/extraClass/extraClass.repository')).default;
      
      // Update the extra class with Zoom meeting details
      const updateResult = await ExtraClassRepository.updateZoomMeetingDetails(
        extraClassId.toString(),
        {
          zoom_meeting_id: response.data.id.toString(),
          zoom_meeting_password: response.data.password,
          zoom_join_url: response.data.join_url,
          zoom_start_url: response.data.start_url,
        }
      );

      if (!updateResult?.success) {
        logger.error("Failed to update extra class with zoom meeting details");
        return new serviceResponse<null>(false, 400, "Failed to update extra class with zoom meeting details", null);
      }

      return new serviceResponse<{ 
        meeting_id: string;
        password: string;
        join_url: string;
        start_url: string;
      }>(true, 200, "Zoom meeting created successfully for extra class", {
        meeting_id: response.data.id.toString(),
        password: response.data.password,
        join_url: response.data.join_url,
        start_url: response.data.start_url,
      });
    } catch (err: any) {
      logger.error(`Error creating zoom meeting for extra class: ${err.response?.data || err.message}`);
      return new serviceResponse<null>(false, 500, "Error creating zoom meeting for extra class", null);
    }
  }

  /**
   * Fetch recording for Extra Class meeting
   */
  async getZoomMeetingRecordingLinkForExtraClass(meeting_id: string, access_token: string, extraClassId: string) {
    try {
      logger.info(`Fetching recording for extra class meeting ${meeting_id}, extra class ${extraClassId}`);
      
      const response = await axios.get(`${env.zoomBaseUri}/v2/meetings/${meeting_id}/recordings`, {
        headers: {
          Authorization: `Bearer ${access_token}`,
          "Content-Type": "application/json",
        }
      });

      logger.info(`Zoom API response for extra class meeting ${meeting_id}: ${JSON.stringify(response.data, null, 2)}`);

      // Check if recordings exist
      if (!response.data || !response.data.recording_files || response.data.recording_files.length === 0) {
        logger.warn(`No recordings found for extra class meeting ${meeting_id}`);
        return new serviceResponse<null>(false, 404, "No recordings found for this meeting", null);
      }

      // Use the top-level share_url from the response
      const shareUrl = response.data.share_url;
      const password = response.data.password || response.data.recording_play_passcode;
      
      if (!shareUrl) {
        logger.error(`Recording file found but no share_url for extra class meeting ${meeting_id}`);
        return new serviceResponse<null>(false, 400, "Recording file found but no share URL available", null);
      }

      logger.info(`Found recording URL for extra class meeting ${meeting_id}: ${shareUrl}`);

      // Import ExtraClassRepository dynamically to avoid circular imports
      const ExtraClassRepository = (await import('@/repository/extraClass/extraClass.repository')).default;
      
      const addRecordingResult = await ExtraClassRepository.addMeetingRecordingUrl(
        extraClassId, 
        shareUrl, 
        password
      );
      
      if (!addRecordingResult?.success) {
        logger.error("Failed to add recording url to extra class");
        return new serviceResponse<null>(false, 400, "Failed to add recording url to extra class", null);
      }
      
      logger.info(`Successfully added recording URL to extra class ${extraClassId}`);
      return addRecordingResult;
    } catch (error: any) {
      logger.error(`Error fetching recording for extra class meeting ${meeting_id}: ${error.message}`);
      
      if (error.response) {
        logger.error(`Zoom API error response: ${JSON.stringify(error.response.data)}`);
        
        if (error.response.status === 404) {
          return new serviceResponse<null>(false, 404, "Meeting not found or no recordings available", null);
        } else if (error.response.status === 401) {
          return new serviceResponse<null>(false, 401, "Invalid access token", null);
        } else if (error.response.status === 403) {
          return new serviceResponse<null>(false, 403, "Insufficient permissions to access recordings", null);
        }
      }
      
      return new serviceResponse<null>(false, 500, `Error fetching recording: ${error.message}`, null);
    }
  }
}

export default new ZoomService();