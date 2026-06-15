import { Request, Response } from "express";
import "@/Types/requests.d";
import asyncHandler from "@/utils/asynchandler";
import asyncResponse from "@/utils/asyncResponse";
import asyncError from "@/utils/asyncError";
import logger from "@/utils/logger";
import EnrollmentService from "@/services/Enrollment/enrollment.service";
import EnrollmentRepository from "@/repository/Enrollment/enrollment.repository";

class EnrollmentController {
    private repository = new EnrollmentRepository();
    private service = new EnrollmentService(this.repository);

    // Get all enrollments for admin dashboard
    getAllEnrollments = asyncHandler(async (req: Request, res: Response) => {
        console.log('getAllEnrollments controller called');
        console.log('User:', req.User);
        
        const { page = 1, limit = 50, startDate, endDate, studentId, course_id, search } = req.query;

        const enrollmentsService = await this.service.getAllEnrollments(
            Number(page), 
            Number(limit), 
            startDate as string, 
            endDate as string,
            studentId as string,
            course_id as string,
            search as string
        );

        console.log('Enrollments service result:', enrollmentsService);
        return res.status(enrollmentsService.status).json(new asyncResponse(enrollmentsService.status, enrollmentsService.message, enrollmentsService.data));
    });

    // Get enrollment statistics for admin dashboard
    getEnrollmentStats = asyncHandler(async (req: Request, res: Response) => {
        const { startDate, endDate } = req.query;

        const statsService = await this.service.getEnrollmentStats(
            startDate as string, 
            endDate as string
        );

        return res.status(statsService.status).json(new asyncResponse(statsService.status, statsService.message, statsService.data));
    });

    // Get enrollment by ID
    getEnrollmentById = asyncHandler(async (req: Request, res: Response) => {
        const { id } = req.params;

        if (!id) {
            logger.error("Missing enrollment ID");
            return res.status(400).json(new asyncError(400, "Enrollment ID is required", []));
        }

        const enrollmentService = await this.service.getEnrollmentById(id);
        return res.status(enrollmentService.status).json(new asyncResponse(enrollmentService.status, enrollmentService.message, enrollmentService.data));
    });

    // Update enrollment status
    updateEnrollmentStatus = asyncHandler(async (req: Request, res: Response) => {
        const { id } = req.params;
        const { status } = req.body;

        if (!id) {
            logger.error("Missing enrollment ID");
            return res.status(400).json(new asyncError(400, "Enrollment ID is required", []));
        }

        if (!status) {
            logger.error("Missing status");
            return res.status(400).json(new asyncError(400, "Status is required", []));
        }

        const updateService = await this.service.updateEnrollmentStatus(id, status);
        return res.status(updateService.status).json(new asyncResponse(updateService.status, updateService.message, updateService.data));
    });

    // Update payment status
    updatePaymentStatus = asyncHandler(async (req: Request, res: Response) => {
        const { id } = req.params;
        const { paymentStatus } = req.body;

        if (!id) {
            logger.error("Missing enrollment ID");
            return res.status(400).json(new asyncError(400, "Enrollment ID is required", []));
        }

        if (!paymentStatus) {
            logger.error("Missing payment status");
            return res.status(400).json(new asyncError(400, "Payment status is required", []));
        }

        const updateService = await this.service.updatePaymentStatus(id, paymentStatus);
        return res.status(updateService.status).json(new asyncResponse(updateService.status, updateService.message, updateService.data));
    });

    // Manually expire enrollment
    expireEnrollment = asyncHandler(async (req: Request, res: Response): Promise<Response> => {
        const userId = req.User?.userId;
        if(!userId){
            logger.error("User not authenticated");
            return res.status(401).json(new asyncError(401,"User not authenticated",[]));
        }

        const { id } = req.params;
        
        if (!id) {
            logger.error("Enrollment ID is required");
            return res.status(400).json(new asyncError(400, "Enrollment ID is required", []));
        }

        const expireResponse = await this.service.expireEnrollment(id);
        if (!expireResponse?.success) {
            logger.error("Enrollment could not be expired");
            return res.status(expireResponse.status).json(new asyncError(expireResponse.status, expireResponse.message, []));
        }

        return res.status(expireResponse.status).json(new asyncResponse(expireResponse.status, expireResponse.message, expireResponse.data));
    });

    // Update expire date
    updateExpireDate = asyncHandler(async (req: Request, res: Response) => {
        const { id } = req.params;
        const { expire_date } = req.body;

        if (!id) {
            logger.error("Missing enrollment ID");
            return res.status(400).json(new asyncError(400, "Enrollment ID is required", []));
        }

        if (!expire_date) {
            logger.error("Missing expire date");
            return res.status(400).json(new asyncError(400, "Expire date is required", []));
        }

        const updateService = await this.service.updateExpireDate(id, expire_date);
        return res.status(updateService.status).json(new asyncResponse(updateService.status, updateService.message, updateService.data));
    });

    // Get enrollment by student ID and course ID
    getEnrollmentByStudentAndCourse = asyncHandler(async (req: Request, res: Response) => {
        const userDetails = req.User;
        
        if (!userDetails) {
            logger.error("Student not authenticated");
            return res.status(401).json(new asyncError(401, "Student not authenticated", []));
        }

        const { courseId } = req.params;
        
        if (!courseId) {
            return res.status(400).json(new asyncError(400, "Course ID is required", []));
        }

        const enrollmentService = await this.service.getEnrollmentByStudentAndCourse(userDetails.userId, courseId);
        return res.status(enrollmentService.status).json(new asyncResponse(enrollmentService.status, enrollmentService.message, enrollmentService.data));
    });

    // Get enrollments by student ID
    getEnrollmentsByStudentId = asyncHandler(async (req: Request, res: Response) => {
        console.log('=== ENROLLMENT CONTROLLER DEBUG START ===');
        console.log('getEnrollmentsByStudentId controller called');
        console.log('Request headers:', req.headers);
        console.log('Request cookies:', req.cookies);
        
        const userDetails = req.User;
        console.log('User details from request:', userDetails);
        
        if (!userDetails) {
            console.log('No user details found - authentication failed');
            logger.error("Student not authenticated");
            return res.status(401).json(new asyncError(401, "Student not authenticated", []));
        }

        console.log('getEnrollmentsByStudentId controller called for user:', userDetails.userId);
        
        const enrollmentsService = await this.service.getEnrollmentsByStudentId(userDetails.userId);
        
        console.log('Student enrollments service result:', enrollmentsService);
        console.log('=== ENROLLMENT CONTROLLER DEBUG END ===');
        return res.status(enrollmentsService.status).json(new asyncResponse(enrollmentsService.status, enrollmentsService.message, enrollmentsService.data));
    });

    // Create new enrollment (for free courses)
    createEnrollment = asyncHandler(async (req: Request, res: Response) => {
        console.log('createEnrollment controller called');
        console.log('Request body:', req.body);
        
        const userDetails = req.User;
        console.log('User details from request:', userDetails);
        
        if (!userDetails) {
            console.log('No user details found - authentication failed');
            logger.error("Student not authenticated");
            return res.status(401).json(new asyncError(401, "Student not authenticated", []));
        }

        const { courseId, pricingPlanId } = req.body;

        if (!courseId) {
            logger.error("Missing course ID");
            return res.status(400).json(new asyncError(400, "Course ID is required", []));
        }

        console.log('Creating enrollment for user:', userDetails.userId, 'in course:', courseId);
        
        const enrollmentService = await this.service.createEnrollment(userDetails.userId, courseId, pricingPlanId);

        console.log('Create enrollment service result:', enrollmentService);
        return res.status(enrollmentService.status).json(new asyncResponse(enrollmentService.status, enrollmentService.message, enrollmentService.data));
    });

    // Start a one-time 7-day free trial for a free-trial-enabled course.
    startTrial = asyncHandler(async (req: Request, res: Response) => {
        const userDetails = req.User;
        if (!userDetails) {
            logger.error("Student not authenticated");
            return res.status(401).json(new asyncError(401, "Student not authenticated", []));
        }

        const { courseId } = req.body;
        if (!courseId) {
            logger.error("Missing course ID");
            return res.status(400).json(new asyncError(400, "Course ID is required", []));
        }

        const trialService = await this.service.startTrial(userDetails.userId, courseId);
        if (!trialService.success) {
            return res.status(trialService.status).json(new asyncError(trialService.status, trialService.message, []));
        }
        return res.status(trialService.status).json(new asyncResponse(trialService.status, trialService.message, trialService.data));
    });

    // Delete enrollment by ID
    deleteEnrollment = asyncHandler(async (req: Request, res: Response) => {
        console.log('deleteEnrollment controller called');
        console.log('Request params:', req.params);
        
        const { id } = req.params;

        if (!id) {
            logger.error("Missing enrollment ID");
            return res.status(400).json(new asyncError(400, "Enrollment ID is required", []));
        }

        console.log('Deleting enrollment with ID:', id);
        
        const deleteService = await this.service.deleteEnrollment(id);
        
        console.log('Delete enrollment service result:', deleteService);
        return res.status(deleteService.status).json(new asyncResponse(deleteService.status, deleteService.message, deleteService.data));
    });

    // Delete multiple enrollments by IDs
    deleteMultipleEnrollments = asyncHandler(async (req: Request, res: Response) => {
        console.log('deleteMultipleEnrollments controller called');
        console.log('Request body:', req.body);
        
        const { enrollmentIds } = req.body;

        if (!enrollmentIds || !Array.isArray(enrollmentIds) || enrollmentIds.length === 0) {
            logger.error("Missing or invalid enrollment IDs");
            return res.status(400).json(new asyncError(400, "Enrollment IDs array is required and must not be empty", []));
        }

        console.log('Deleting enrollments with IDs:', enrollmentIds);
        
        const deleteService = await this.service.deleteMultipleEnrollments(enrollmentIds);
        
        console.log('Delete multiple enrollments service result:', deleteService);
        return res.status(deleteService.status).json(new asyncResponse(deleteService.status, deleteService.message, deleteService.data));
    });

    // Get enrollment deletion summary
    getEnrollmentDeletionSummary = asyncHandler(async (req: Request, res: Response) => {
        console.log('getEnrollmentDeletionSummary controller called');
        console.log('Request params:', req.params);
        
        const { id } = req.params;

        if (!id) {
            logger.error("Missing enrollment ID");
            return res.status(400).json(new asyncError(400, "Enrollment ID is required", []));
        }

        console.log('Getting deletion summary for enrollment ID:', id);
        
        const summaryService = await this.service.getEnrollmentDeletionSummary(id);
        
        console.log('Enrollment deletion summary service result:', summaryService);
        return res.status(summaryService.status).json(new asyncResponse(summaryService.status, summaryService.message, summaryService.data));
    });
}

export default new EnrollmentController();
