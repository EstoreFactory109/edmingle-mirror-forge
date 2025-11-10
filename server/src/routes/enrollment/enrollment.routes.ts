import { Router } from "express";
import EnrollmentController from "@/controller/enrollment.controller";
import AdminEnrollmentController from "@/controller/adminEnrollment.controller";
import authenticate from "@/middleware/auth/auth.middleware";

const router = Router();

// Apply authentication middleware to all routes
router.use(authenticate);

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
