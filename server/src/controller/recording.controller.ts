import { Request, Response } from "express";
import "@/Types/requests.d";
import asyncHandler from "@/utils/asynchandler";
import asyncResponse from "@/utils/asyncResponse";
import asyncError from "@/utils/asyncError";
import logger from "@/utils/logger";
import RecordingService from "@/services/Recording/recording.service";
import RecordingRepository from "@/repository/Recording/recording.repository";

class RecordingController {
    private repository = new RecordingRepository();
    private service = new RecordingService(this.repository);

    // Get all recordings for admin
    getAllRecordings = asyncHandler(async (req: Request, res: Response) => {
        console.log('getAllRecordings controller called');
        
        const { page = 1, limit = 50 } = req.query;

        const recordingsService = await this.service.getAllRecordings(
            Number(page), 
            Number(limit)
        );

        console.log('Recordings service result:', recordingsService);
        return res.status(recordingsService.status).json(new asyncResponse(recordingsService.status, recordingsService.message, recordingsService.data));
    });

    // Get recordings for student
    getStudentRecordings = asyncHandler(async (req: Request, res: Response) => {
        console.log('getStudentRecordings controller called');
        
        const { page = 1, limit = 50 } = req.query;
        const studentId = req.User?.userId;

        if (!studentId) {
            logger.error("Student ID not found in request");
            return res.status(401).json(new asyncError(401, "Student not authenticated", []));
        }

        const recordingsService = await this.service.getStudentRecordings(
            studentId,
            Number(page), 
            Number(limit)
        );

        console.log('Student recordings service result:', recordingsService);
        return res.status(recordingsService.status).json(new asyncResponse(recordingsService.status, recordingsService.message, recordingsService.data));
    });

    // Get recordings for trainer
    getTrainerRecordings = asyncHandler(async (req: Request, res: Response) => {
        console.log('getTrainerRecordings controller called');
        
        const { page = 1, limit = 50 } = req.query;
        const trainerId = req.User?.userId;

        if (!trainerId) {
            logger.error("Trainer ID not found in request");
            return res.status(401).json(new asyncError(401, "Trainer not authenticated", []));
        }

        const recordingsService = await this.service.getTrainerRecordings(
            trainerId,
            Number(page), 
            Number(limit)
        );

        console.log('Trainer recordings service result:', recordingsService);
        return res.status(recordingsService.status).json(new asyncResponse(recordingsService.status, recordingsService.message, recordingsService.data));
    });
}

export default new RecordingController();
