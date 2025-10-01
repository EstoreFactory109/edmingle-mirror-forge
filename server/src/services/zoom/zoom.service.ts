import 'dotenv/config'
import { env } from "@/config/configurations";
import axios from "axios";
import serviceResponse from "@/utils/serviceResponse";
import base64 from "base-64";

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
    }
  }

  async createZoomMeeting(access_token: string, time: string, duration: number, title: string) {
    try {
      const response = await axios.post(
        `${env.zoomBaseUri}/v2/users/me/meetings`,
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
          },
        },
        {
          headers: {
            Authorization: `Bearer ${access_token}`,
            "Content-Type": "application/json",
          }
        }
      )
      
      return new serviceResponse<any>(true, 200, "Zoom meeting created successfully", response.data);
    } catch (err: any) {
      console.error("Error creating zoom meeting:", err.response?.data || err.message);
    }
  }

}
