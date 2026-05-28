import { Router } from "express";
import DashboardController from "@/controller/dashboard.controller";
import authenticate from "@/middleware/auth/auth.middleware";

const router = Router();

// Apply authentication middleware to all routes
router.use(authenticate);

// Get dashboard statistics
router.get('/stats', DashboardController.getDashboardStats);

// Get recent activity
router.get('/recent-activity', DashboardController.getRecentActivity);

// Get permanent Demo Class meeting start URL (for admin to start the meeting)
router.get('/demo-class-meeting', DashboardController.getDemoClassMeeting);

export default router;
