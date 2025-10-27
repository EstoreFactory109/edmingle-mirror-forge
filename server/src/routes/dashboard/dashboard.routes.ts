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

export default router;
