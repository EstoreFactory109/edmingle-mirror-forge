import { Request, Response } from "express";
import "@/Types/requests.d";
import asyncHandler from "@/utils/asynchandler";
import asyncResponse from "@/utils/asyncResponse";
import asyncError from "@/utils/asyncError";
import logger from "@/utils/logger";
import axios from "axios";
import DashboardService from "@/services/Dashboard/dashboard.service";
import DashboardRepository from "@/repository/Dashboard/dashboard.repository";
import PermanentZoomMeeting from "@/models/Meeting/permanent_zoom_meeting.model";
import ZoomService from "@/services/zoom/zoom.service";
import { env } from "@/config/configurations";

class DashboardController {
    private repository = new DashboardRepository();
    private service = new DashboardService(this.repository);

    // Get dashboard statistics
    getDashboardStats = asyncHandler(async (req: Request, res: Response) => {
        console.log('getDashboardStats controller called');
        
        const statsService = await this.service.getDashboardStats();
        
        console.log('Dashboard stats service result:', statsService);
        return res.status(statsService.status).json(new asyncResponse(statsService.status, statsService.message, statsService.data));
    });

    // Get recent activity
    getRecentActivity = asyncHandler(async (req: Request, res: Response) => {
        const { limit = 10 } = req.query;
        
        const activityService = await this.service.getRecentActivity(Number(limit));
        
        return res.status(activityService.status).json(new asyncResponse(activityService.status, activityService.message, activityService.data));
    });

    // Get the permanent Demo Class meeting with fresh start_url for admin
    getDemoClassMeeting = asyncHandler(async (req: Request, res: Response) => {
        const meeting = await PermanentZoomMeeting.findOne({ is_active: true, topic: 'Demo Class' })
            .select('topic join_url meeting_id status');

        if (!meeting) {
            return res.status(404).json(new asyncResponse(404, 'No active Demo Class meeting found', null));
        }

        // Fetch fresh start_url from Zoom API (contains a valid ZAK token for host auth).
        // A Google Meet room (meeting_id "spaces/...") has no separate host link: the
        // join URL is the start URL, so there is nothing to refresh.
        let startUrl: string = meeting.join_url;
        const isMeetRoom = String(meeting.meeting_id).startsWith('spaces/');
        try {
            if (isMeetRoom) {
                return res.status(200).json(new asyncResponse(200, 'Demo Class meeting fetched', {
                    topic: meeting.topic,
                    meeting_id: meeting.meeting_id,
                    start_url: meeting.join_url,
                    join_url: meeting.join_url,
                    status: meeting.status,
                }));
            }
            const tokenResponse = await ZoomService.getAccessToken();
            if (tokenResponse?.success && tokenResponse.data?.access_token) {
                const zoomResponse = await axios.get(
                    `${env.zoomBaseUri}/v2/meetings/${meeting.meeting_id}`,
                    {
                        headers: {
                            Authorization: `Bearer ${tokenResponse.data.access_token}`,
                            "Content-Type": "application/json",
                        },
                    }
                );
                startUrl = zoomResponse.data.start_url;
            }
        } catch (error: any) {
            logger.error(`Failed to fetch fresh start_url from Zoom API: ${error.message}`);
        }

        return res.status(200).json(new asyncResponse(200, 'Demo Class meeting fetched', {
            topic: meeting.topic,
            meeting_id: meeting.meeting_id,
            start_url: startUrl,
            join_url: meeting.join_url,
            status: meeting.status,
        }));
    });
}

export default new DashboardController();
