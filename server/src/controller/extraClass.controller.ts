import ExtraClassService from "@/services/extraClass/extraClass.service";
import ExtraClassRepository from "@/repository/extraClass/extraClass.repository";
import logger from "@/utils/logger";
import { Request, Response } from "express";
import "@/Types/requests.d";
import asyncHandler from "@/utils/asynchandler";
import asyncError from "@/utils/asyncError";
import asyncResponse from "@/utils/asyncResponse";
import { IExtraClass } from "@/Types/Models.Types";
import Profile from "@/models/Profile/profile.model";
import { validateRecurrence } from "@/utils/extraClassRecurrence";
import { ExtraClassOccurrenceGeneratorService } from "@/services/BackgroundAutomation/extraClassOccurrenceGenerator.service";
import extraClassZoomAutomation from "@/services/BackgroundAutomation/extraClassZoomAutomation.service";

// If the Q&A reminder is enabled, a valid form link must be provided.
const validateQaForm = (data: Partial<IExtraClass>): string | null => {
    if (!data.qa_form_enabled) return null;
    const link = (data.qa_form_link || "").trim();
    if (!/^https?:\/\/\S+$/i.test(link)) {
        return "A valid question-form link (http/https URL) is required when Q&A reminders are enabled";
    }
    return null;
};

class ExtraClassController {
    private repository = ExtraClassRepository;
    private service = new ExtraClassService(this.repository);

    // Create Extra Class
    createExtraClass = asyncHandler(async (req: Request, res: Response): Promise<Response> => {
        const userId = req.User?.userId;
        const extraClassData: IExtraClass = req.body;

        if (!req.User) {
            logger.error("User not authenticated");
            return res.status(401).json(new asyncError(401, "User not authenticated", []));
        }

        if (!userId) {
            logger.error("User not authenticated");
            return res.status(401).json(new asyncError(401, "User not authenticated", []));
        }

        // Permanent (recurring) class: create an undated template and materialize its
        // upcoming occurrences immediately. Temporary path below is left unchanged.
        if (extraClassData.class_type === 'permanent') {
            const recurrenceError = validateRecurrence(extraClassData.recurrence);
            if (recurrenceError) {
                logger.error(`Invalid recurrence: ${recurrenceError}`);
                return res.status(400).json(new asyncError(400, recurrenceError, []));
            }
            if (extraClassData.student_id && !Array.isArray(extraClassData.student_id)) {
                return res.status(400).json(new asyncError(400, "student_id must be an array", []));
            }
            if (extraClassData.batch_ids !== undefined && !Array.isArray(extraClassData.batch_ids)) {
                return res.status(400).json(new asyncError(400, "batch_ids must be an array", []));
            }
            const qaError = validateQaForm(extraClassData);
            if (qaError) {
                return res.status(400).json(new asyncError(400, qaError, []));
            }

            const createResp = await this.service.createPermanentTemplate(userId, extraClassData);
            if (!createResp?.success || !createResp.data?.extraClass) {
                return res.status(createResp.status).json(new asyncError(createResp.status, createResp.message, []));
            }
            try {
                await ExtraClassOccurrenceGeneratorService.getInstance().generateForTemplate(createResp.data.extraClass);
            } catch (e) {
                logger.error(`Occurrence generation after template create failed: ${e}`);
            }
            return res.status(createResp.status).json(new asyncResponse(createResp.status, createResp.message, createResp.data));
        }

        // Validate required fields
        if (!extraClassData.date || !extraClassData.start_time || !extraClassData.end_time || !extraClassData.trainer_id) {
            logger.error("Required fields missing: date, start_time, end_time, trainer_id");
            return res.status(400).json(new asyncError(400, "Required fields missing: date, start_time, end_time, trainer_id", []));
        }

        // Validate date - Parse date string directly to avoid timezone issues
        const dateValue = extraClassData.date instanceof Date 
            ? extraClassData.date 
            : new Date(extraClassData.date);
        
        const now = new Date();
        const todayOnly = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        const dateOnly = new Date(dateValue.getFullYear(), dateValue.getMonth(), dateValue.getDate());

        if (dateOnly < todayOnly) {
            logger.error("Date must be today or in the future");
            return res.status(400).json(new asyncError(400, "Date must be today or in the future", []));
        }

        // Validate time format
        const timeRegex = /^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/;
        if (!timeRegex.test(extraClassData.start_time) || !timeRegex.test(extraClassData.end_time)) {
            logger.error("Time must be in HH:MM format (24-hour)");
            return res.status(400).json(new asyncError(400, "Time must be in HH:MM format (24-hour)", []));
        }

        // Validate end time is after start time
        const [startHour, startMin] = extraClassData.start_time.split(':').map(Number);
        const [endHour, endMin] = extraClassData.end_time.split(':').map(Number);
        const startMinutes = startHour * 60 + startMin;
        const endMinutes = endHour * 60 + endMin;

        if (endMinutes <= startMinutes) {
            logger.error("End time must be after start time");
            return res.status(400).json(new asyncError(400, "End time must be after start time", []));
        }

        // Validate studentId array if provided
        if (extraClassData.student_id && !Array.isArray(extraClassData.student_id)) {
            logger.error("student_id must be an array");
            return res.status(400).json(new asyncError(400, "student_id must be an array", []));
        }

        // Validate batch_ids array if provided (optional; for multi-batch selection)
        if (extraClassData.batch_ids !== undefined) {
            if (!Array.isArray(extraClassData.batch_ids)) {
                return res.status(400).json(new asyncError(400, "batch_ids must be an array", []));
            }
        }

        const createExtraClassResponse = await this.service.createExtraClass(userId, extraClassData);
        if (!createExtraClassResponse?.success) {
            logger.error("Extra class could not be created");
            return res.status(createExtraClassResponse.status).json(new asyncError(createExtraClassResponse.status, createExtraClassResponse.message, []));
        }

        return res.status(createExtraClassResponse.status).json(new asyncResponse(createExtraClassResponse.status, createExtraClassResponse.message, createExtraClassResponse.data));
    });

    // Get Extra Class by ID
    getExtraClassById = asyncHandler(async (req: Request, res: Response): Promise<Response> => {
        const { id } = req.params;

        if (!id) {
            logger.error("Extra Class ID is required");
            return res.status(400).json(new asyncError(400, "Extra Class ID is required", []));
        }

        const getExtraClassResponse = await this.service.getExtraClassById(id);
        if (!getExtraClassResponse?.success) {
            logger.error("Extra class could not be retrieved");
            return res.status(getExtraClassResponse.status).json(new asyncError(getExtraClassResponse.status, getExtraClassResponse.message, []));
        }

        return res.status(getExtraClassResponse.status).json(new asyncResponse(getExtraClassResponse.status, getExtraClassResponse.message, getExtraClassResponse.data));
    });

    // Get All Extra Classes
    getAllExtraClasses = asyncHandler(async (req: Request, res: Response): Promise<Response> => {
        const getAllExtraClassesResponse = await this.service.getAllExtraClasses();
        if (!getAllExtraClassesResponse?.success) {
            logger.error("Extra classes could not be retrieved");
            return res.status(getAllExtraClassesResponse.status).json(new asyncError(getAllExtraClassesResponse.status, getAllExtraClassesResponse.message, []));
        }

        // Extract extraClasses array from the response data
        const extraClasses = getAllExtraClassesResponse.data?.extraClasses || [];
        return res.status(getAllExtraClassesResponse.status).json(new asyncResponse(getAllExtraClassesResponse.status, getAllExtraClassesResponse.message, extraClasses));
    });

    // Get Extra Classes by Trainer ID
    getExtraClassesByTrainerId = asyncHandler(async (req: Request, res: Response): Promise<Response> => {
        const { trainerId } = req.params;

        if (!trainerId) {
            logger.error("Trainer ID is required");
            return res.status(400).json(new asyncError(400, "Trainer ID is required", []));
        }

        const getExtraClassesResponse = await this.service.getExtraClassesByTrainerId(trainerId);
        if (!getExtraClassesResponse?.success) {
            logger.error("Extra classes could not be retrieved");
            return res.status(getExtraClassesResponse.status).json(new asyncError(getExtraClassesResponse.status, getExtraClassesResponse.message, []));
        }

        const extraClasses = getExtraClassesResponse.data?.extraClasses || [];
        return res.status(getExtraClassesResponse.status).json(new asyncResponse(getExtraClassesResponse.status, getExtraClassesResponse.message, extraClasses));
    });

    // Get Extra Classes by Student ID (for student portal)
    getExtraClassesByStudentId = asyncHandler(async (req: Request, res: Response): Promise<Response> => {
        const userDetails = req.User;
        
        if (!userDetails) {
            logger.error("Student not authenticated");
            return res.status(401).json(new asyncError(401, "Student not authenticated", []));
        }

        const getExtraClassesResponse = await this.service.getExtraClassesByStudentId(userDetails.userId);
        if (!getExtraClassesResponse?.success) {
            logger.error("Extra classes could not be retrieved");
            return res.status(getExtraClassesResponse.status).json(new asyncError(getExtraClassesResponse.status, getExtraClassesResponse.message, []));
        }

        const extraClasses = getExtraClassesResponse.data?.extraClasses || [];
        return res.status(getExtraClassesResponse.status).json(new asyncResponse(getExtraClassesResponse.status, getExtraClassesResponse.message, extraClasses));
    });

    // Get Extra Classes for current trainer (trainer portal)
    getExtraClassesForTrainer = asyncHandler(async (req: Request, res: Response): Promise<Response> => {
        const userDetails = req.User;
        
        if (!userDetails) {
            logger.error("Trainer not authenticated");
            return res.status(401).json(new asyncError(401, "Trainer not authenticated", []));
        }

        // Verify user is a trainer
        const user = await Profile.findById(userDetails.userId);
        if (!user || user.role !== "trainer") {
            logger.error("User is not a trainer");
            return res.status(403).json(new asyncError(403, "User is not a trainer", []));
        }

        const getExtraClassesResponse = await this.service.getExtraClassesByTrainerId(userDetails.userId);
        if (!getExtraClassesResponse?.success) {
            logger.error("Extra classes could not be retrieved");
            return res.status(getExtraClassesResponse.status).json(new asyncError(getExtraClassesResponse.status, getExtraClassesResponse.message, []));
        }

        const extraClasses = getExtraClassesResponse.data?.extraClasses || [];
        return res.status(getExtraClassesResponse.status).json(new asyncResponse(getExtraClassesResponse.status, getExtraClassesResponse.message, extraClasses));
    });

    // Get Today's Extra Classes
    getTodayExtraClasses = asyncHandler(async (req: Request, res: Response): Promise<Response> => {
        logger.info("Getting today's extra classes");
        
        const getTodayExtraClassesResponse = await this.service.getTodayExtraClasses();
        if (!getTodayExtraClassesResponse?.success) {
            logger.error("Today's extra classes could not be retrieved");
            return res.status(getTodayExtraClassesResponse.status).json(new asyncError(getTodayExtraClassesResponse.status, getTodayExtraClassesResponse.message, []));
        }

        const extraClasses = getTodayExtraClassesResponse.data?.extraClasses || [];
        return res.status(getTodayExtraClassesResponse.status).json(new asyncResponse(getTodayExtraClassesResponse.status, getTodayExtraClassesResponse.message, extraClasses));
    });

    // Update Extra Class
    updateExtraClass = asyncHandler(async (req: Request, res: Response): Promise<Response> => {
        const { id } = req.params;
        const userId = req.User?.userId;
        const extraClassData: Partial<IExtraClass> = req.body;

        if (!req.User) {
            logger.error("User not authenticated");
            return res.status(401).json(new asyncError(401, "User not authenticated", []));
        }

        if (!userId) {
            logger.error("User not authenticated");
            return res.status(401).json(new asyncError(401, "User not authenticated", []));
        }

        if (!id) {
            logger.error("Extra Class ID is required");
            return res.status(400).json(new asyncError(400, "Extra Class ID is required", []));
        }

        // Permanent template edit: validate & update the recurrence rule, then
        // regenerate future occurrences. Temporary path below is left unchanged.
        if (extraClassData.class_type === 'permanent') {
            const recurrenceError = validateRecurrence(extraClassData.recurrence);
            if (recurrenceError) {
                logger.error(`Invalid recurrence: ${recurrenceError}`);
                return res.status(400).json(new asyncError(400, recurrenceError, []));
            }
            const qaError = validateQaForm(extraClassData);
            if (qaError) {
                return res.status(400).json(new asyncError(400, qaError, []));
            }
            const updResp = await this.service.updatePermanentTemplate(id, extraClassData);
            if (!updResp?.success || !updResp.data?.extraClass) {
                return res.status(updResp.status).json(new asyncError(updResp.status, updResp.message, []));
            }
            try {
                await ExtraClassOccurrenceGeneratorService.getInstance().generateForTemplate(updResp.data.extraClass);
            } catch (e) {
                logger.error(`Occurrence regeneration after template update failed: ${e}`);
            }
            return res.status(updResp.status).json(new asyncResponse(updResp.status, updResp.message, updResp.data));
        }

        // Validate time format if provided
        const timeRegex = /^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/;
        if (extraClassData.start_time && !timeRegex.test(extraClassData.start_time)) {
            logger.error("Start time must be in HH:MM format (24-hour)");
            return res.status(400).json(new asyncError(400, "Start time must be in HH:MM format (24-hour)", []));
        }

        if (extraClassData.end_time && !timeRegex.test(extraClassData.end_time)) {
            logger.error("End time must be in HH:MM format (24-hour)");
            return res.status(400).json(new asyncError(400, "End time must be in HH:MM format (24-hour)", []));
        }

        // Validate end time is after start time if both are provided
        if (extraClassData.start_time && extraClassData.end_time) {
            const [startHour, startMin] = extraClassData.start_time.split(':').map(Number);
            const [endHour, endMin] = extraClassData.end_time.split(':').map(Number);
            const startMinutes = startHour * 60 + startMin;
            const endMinutes = endHour * 60 + endMin;

            if (endMinutes <= startMinutes) {
                logger.error("End time must be after start time");
                return res.status(400).json(new asyncError(400, "End time must be after start time", []));
            }
        }

        // Validate studentId array if provided
        if (extraClassData.student_id && !Array.isArray(extraClassData.student_id)) {
            logger.error("student_id must be an array");
            return res.status(400).json(new asyncError(400, "student_id must be an array", []));
        }

        // Validate batch_ids array if provided
        if (extraClassData.batch_ids !== undefined && !Array.isArray(extraClassData.batch_ids)) {
            return res.status(400).json(new asyncError(400, "batch_ids must be an array", []));
        }

        const updateExtraClassResponse = await this.service.updateExtraClass(id, extraClassData);
        if (!updateExtraClassResponse?.success) {
            logger.error("Extra class could not be updated");
            return res.status(updateExtraClassResponse.status).json(new asyncError(updateExtraClassResponse.status, updateExtraClassResponse.message, []));
        }

        return res.status(updateExtraClassResponse.status).json(new asyncResponse(updateExtraClassResponse.status, updateExtraClassResponse.message, updateExtraClassResponse.data));
    });

    // Delete Extra Class
    deleteExtraClass = asyncHandler(async (req: Request, res: Response): Promise<Response> => {
        const { id } = req.params;
        const userId = req.User?.userId;

        if (!req.User) {
            logger.error("User not authenticated");
            return res.status(401).json(new asyncError(401, "User not authenticated", []));
        }

        if (!userId) {
            logger.error("User not authenticated");
            return res.status(401).json(new asyncError(401, "User not authenticated", []));
        }

        if (!id) {
            logger.error("Extra Class ID is required");
            return res.status(400).json(new asyncError(400, "Extra Class ID is required", []));
        }

        const deleteExtraClassResponse = await this.service.deleteExtraClass(id);
        if (!deleteExtraClassResponse?.success) {
            logger.error("Extra class could not be deleted");
            return res.status(deleteExtraClassResponse.status).json(new asyncError(deleteExtraClassResponse.status, deleteExtraClassResponse.message, []));
        }

        return res.status(deleteExtraClassResponse.status).json(new asyncResponse(deleteExtraClassResponse.status, deleteExtraClassResponse.message, deleteExtraClassResponse.data));
    });

    // On-demand meeting creation for a scheduled session (occurrence or temporary class).
    // Called by the admin "Start" and student "Join" buttons so a live Zoom meeting is
    // guaranteed at click time, independent of the just-in-time cron.
    ensureMeeting = asyncHandler(async (req: Request, res: Response): Promise<Response> => {
        const { id } = req.params;

        if (!req.User) {
            return res.status(401).json(new asyncError(401, "User not authenticated", []));
        }
        if (!id) {
            return res.status(400).json(new asyncError(400, "Extra Class ID is required", []));
        }

        const result = await extraClassZoomAutomation.ensureMeetingForExtraClass(id);
        if (!result.success) {
            return res.status(result.status).json(new asyncError(result.status, result.message, []));
        }
        return res.status(result.status).json(new asyncResponse(result.status, result.message, result.data));
    });

    // Manual trigger for clearing Zoom links (admin only)
    triggerClearZoomLinks = asyncHandler(async (req: Request, res: Response): Promise<Response> => {
        const userId = req.User?.userId;
        
        if (!req.User) {
            logger.error("User not authenticated");
            return res.status(401).json(new asyncError(401, "User not authenticated", []));
        }

        if (!userId) {
            logger.error("User not authenticated");
            return res.status(401).json(new asyncError(401, "User not authenticated", []));
        }

        // Check if user is admin
        const user = await Profile.findById(userId);
        if (!user || user.role !== "admin") {
            logger.error("User is not an admin");
            return res.status(403).json(new asyncError(403, "Admin access required", []));
        }

        try {
            logger.info("Manual extra class Zoom links cleanup triggered by admin");
            
            const result = await this.service.clearZoomMeetingLinksFromAllExtraClasses();
            
            logger.info("Manual extra class Zoom links cleanup completed");
            
            if (result.success) {
                return res.status(200).json(new asyncResponse(200, "Zoom links cleanup triggered successfully", { 
                    message: "Zoom meeting links have been cleared from all extra classes.",
                    clearedCount: result.data?.clearedCount || 0,
                    timestamp: new Date().toISOString()
                }));
            } else {
                return res.status(500).json(new asyncError(500, result.message, []));
            }
        } catch (error) {
            logger.error(`Error triggering Zoom links cleanup: ${error}`);
            return res.status(500).json(new asyncError(500, "Failed to trigger Zoom links cleanup", []));
        }
    });
}

export default new ExtraClassController();

