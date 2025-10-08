import { Request, Response } from "express";
import "@/Types/requests.d";
import asyncHandler from "@/utils/asynchandler";
import asyncResponse from "@/utils/asyncResponse";
import asyncError from "@/utils/asyncError";
import logger from "@/utils/logger";
import DashboardService from "@/services/Dashboard/dashboard.service";
import DashboardRepository from "@/repository/Dashboard/dashboard.repository";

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
}

export default new DashboardController();
