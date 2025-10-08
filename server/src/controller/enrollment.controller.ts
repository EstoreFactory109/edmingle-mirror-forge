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
        
        const { page = 1, limit = 50, startDate, endDate } = req.query;

        const enrollmentsService = await this.service.getAllEnrollments(
            Number(page), 
            Number(limit), 
            startDate as string, 
            endDate as string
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
}

export default new EnrollmentController();
