import { Router } from "express";
import EnrollmentController from "@/controller/enrollment.controller";
import AdminEnrollmentController from "@/controller/adminEnrollment.controller";
import authenticate from "@/middleware/auth/auth.middleware";
import { EnrollmentExpirationAutomationService } from "@/services/BackgroundAutomation/enrollmentExpirationAutomation.service";
import logger from "@/utils/logger";

const router = Router();

// Apply authentication middleware to all routes
router.use(authenticate);

// Manual trigger for enrollment expiration check (admin only)
router.post('/admin/trigger-expiration-check', async (req, res) => {
    try {
        logger.info('Manual enrollment expiration check triggered by admin');
        const expirationService = EnrollmentExpirationAutomationService.getInstance();
        await expirationService.manualTrigger();
        res.json({ success: true, message: 'Expiration check triggered. Check server logs for details.' });
    } catch (error: any) {
        logger.error(`Error triggering expiration check: ${error.message}`);
        res.status(500).json({ success: false, message: error.message });
    }
});

// Get all enrollments for admin dashboard
router.get('/admin/all', EnrollmentController.getAllEnrollments);

// Get enrollment statistics for admin dashboard
router.get('/admin/stats', EnrollmentController.getEnrollmentStats);

// Admin: Create enrollment with user update
router.post('/admin/create', AdminEnrollmentController.createEnrollmentWithUserUpdate);

// Get enrollments by student ID (for logged-in student) - MUST come before /:id route
router.get('/student/my-enrollments', EnrollmentController.getEnrollmentsByStudentId);
router.get('/student/course/:courseId', EnrollmentController.getEnrollmentByStudentAndCourse);

// Create new enrollment (for free courses)
router.post('/create', EnrollmentController.createEnrollment);

// Start a one-time 7-day free trial (free-trial-enabled courses)
router.post('/start-trial', EnrollmentController.startTrial);

// Get enrollment by ID
router.get('/:id', EnrollmentController.getEnrollmentById);

// Get enrollment deletion summary
router.get('/:id/deletion-summary', EnrollmentController.getEnrollmentDeletionSummary);

// Update enrollment status
router.patch('/:id/status', EnrollmentController.updateEnrollmentStatus);

// Update payment status
router.patch('/:id/payment-status', EnrollmentController.updatePaymentStatus);

// Manually expire enrollment
router.patch('/:id/expire', EnrollmentController.expireEnrollment);

// Update expire date
router.patch('/:id/expire-date', EnrollmentController.updateExpireDate);

// Delete enrollment by ID
router.delete('/:id', EnrollmentController.deleteEnrollment);

// Delete multiple enrollments
router.delete('/bulk/delete', EnrollmentController.deleteMultipleEnrollments);

export default router;
