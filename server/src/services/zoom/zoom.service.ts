import 'dotenv/config'
import { env } from "@/config/configurations";
import axios from "axios";
import serviceResponse from "@/utils/serviceResponse";
import base64 from "base-64";
import {IAttendance} from "@/Types/Models.Types";
import logger from "@/utils/logger";
import ZoomRepository from "@/repository/zoom/zoom.repository";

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

  async getAttendanceData(uuid:string,batch_id:string){
    const BASE_URI = `${env.zoomBaseUri}/v2/meetings/${uuid}/participants`;
    let next_page_token="";
    let allParticipantsAttendance:IAttendance[]=[];
    let page_number=1;
    const LIMIT_PER_PAGE=100;
    try {
      do{
       const uri = next_page_token?`${BASE_URI}?page_size=${LIMIT_PER_PAGE}&next_page_token=${next_page_token}`:`${BASE_URI}?page_size=${LIMIT_PER_PAGE}`;
       const response = await axios.get(uri);
       if(!response.data){
        logger.error("Failed to fetch attendance data");
        return new serviceResponse<null>(false,400,"Failed to fetch attendance data",null);
       }
      allParticipantsAttendance.push(...response.data.participants.map((participant:any)=>({
        user_id:participant.user_id,
        name:participant.name,
        user_email:participant.email,
        join_time:participant.join_time,
        leave_time:participant.leave_time,
        duration:participant.duration,
        failover:participant.failover,
        status:participant.status,
      })));
      page_number++;
      next_page_token = response.data.next_page_token;

      const attendance = await ZoomRepository.createAttendance(batch_id, allParticipantsAttendance);
      if(!attendance?.success){
        logger.error("Failed to create attendance");
        return new serviceResponse<null>(false,400,"Failed to create attendance",null);
      }
      return attendance;
       
      }while(next_page_token)
    } catch (error) {
      const err = error as Error;
      logger.error(`Error fetching attendance data: ${err.message}`);
      return new serviceResponse<null>(false, 500, "Error fetching attendance data", null);
    }
  }
}

export default new ZoomService();