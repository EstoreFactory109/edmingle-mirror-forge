import BatchService from "@/services/Batch/batch.service";
import BatchRepository from "@/repository/batch/batch.repository";
import logger from "@/utils/logger";
import { Request, Response } from "express";
import "@/Types/requests.d";
import asyncHandler from "@/utils/asynchandler";
import asyncError from "@/utils/asyncError";
import asyncResponse from "@/utils/asyncResponse";
import { IBatch, IBatchSchedule } from "@/Types/Models.Types";
import Profile from "@/models/Profile/profile.model";

class BatchController {
    private repository = BatchRepository;
    private service = new BatchService(this.repository);

    // Batch CRUD Operations
    createBatch = asyncHandler(async (req: Request, res: Response): Promise<Response> => {
        const userId = req.User?.userId;
        const batchData: IBatch = req.body;

        if (!req.User) {
            logger.error("User not authenticated");
            return res.status(401).json(new asyncError(401, "User not authenticated", []));
        }

        if (!userId) {
            logger.error("User not authenticated");
            return res.status(401).json(new asyncError(401, "User not authenticated", []));
        }

        // Validate required fields
        if (!batchData.course_id || !batchData.title || !batchData.start_date || !batchData.end_date || !batchData.max_students) {
            logger.error("Required fields missing: course_id, title, start_date, end_date, max_students");
            return res.status(400).json(new asyncError(400, "Required fields missing: course_id, title, start_date, end_date, max_students", []));
        }

        // Validate dates - Parse date string directly to avoid timezone issues
        const startDateStr = batchData.start_date instanceof Date 
            ? batchData.start_date.toISOString().split('T')[0]
            : String(batchData.start_date);
        const endDateStr = batchData.end_date instanceof Date
            ? batchData.end_date.toISOString().split('T')[0]
            : String(batchData.end_date);
        
        const [startYear, startMonth, startDay] = startDateStr.split('-').map(Number);
        const [endYear, endMonth, endDay] = endDateStr.split('-').map(Number);
        
        const startDateOnly = new Date(startYear, startMonth - 1, startDay); // Month is 0-indexed
        const endDateOnly = new Date(endYear, endMonth - 1, endDay);
        const now = new Date();
        const todayOnly = new Date(now.getFullYear(), now.getMonth(), now.getDate());

        // Debug logging
        logger.info(`Date validation - Input: ${startDateStr}, Parsed: ${startDateOnly.toISOString()}, Today: ${todayOnly.toISOString()}, Comparison: ${startDateOnly < todayOnly}`);

        if (startDateOnly < todayOnly) {
            logger.error("Start date must be today or in the future");
            return res.status(400).json(new asyncError(400, "Start date must be today or in the future", []));
        }

        if (endDateOnly <= startDateOnly) {
            logger.error("End date must be after start date");
            return res.status(400).json(new asyncError(400, "End date must be after start date", []));
        }

        // Validate max_students
        if (batchData.max_students < 1 || batchData.max_students > 1000) {
            logger.error("Maximum students must be between 1 and 1000");
            return res.status(400).json(new asyncError(400, "Maximum students must be between 1 and 1000", []));
        }

        const createBatchResponse = await this.service.createBatch(userId, batchData);
        if (!createBatchResponse?.success) {
            logger.error("Batch could not be created");
            return res.status(createBatchResponse.status).json(new asyncError(createBatchResponse.status, createBatchResponse.message, []));
        }

        return res.status(createBatchResponse.status).json(new asyncResponse(createBatchResponse.status, createBatchResponse.message, createBatchResponse.data));
    });

    getBatchById = asyncHandler(async (req: Request, res: Response): Promise<Response> => {
        const { id } = req.params;

        if (!id) {
            logger.error("Batch ID is required");
            return res.status(400).json(new asyncError(400, "Batch ID is required", []));
        }

        const getBatchResponse = await this.service.getBatchById(id);
        if (!getBatchResponse?.success) {
            logger.error("Batch could not be retrieved");
            return res.status(getBatchResponse.status).json(new asyncError(getBatchResponse.status, getBatchResponse.message, []));
        }

        return res.status(getBatchResponse.status).json(new asyncResponse(getBatchResponse.status, getBatchResponse.message, getBatchResponse.data));
    });

    updateBatch = asyncHandler(async (req: Request, res: Response): Promise<Response> => {
        const { id } = req.params;
        const userId = req.User?.userId;
        const batchData: Partial<IBatch> = req.body;

        if (!req.User) {
            logger.error("User not authenticated");
            return res.status(401).json(new asyncError(401, "User not authenticated", []));
        }

        if (!userId) {
            logger.error("User not authenticated");
            return res.status(401).json(new asyncError(401, "User not authenticated", []));
        }

        if (!id) {
            logger.error("Batch ID is required");
            return res.status(400).json(new asyncError(400, "Batch ID is required", []));
        }

        // Validate dates if provided
        if (batchData.start_date && batchData.end_date) {
            // Parse date string directly to avoid timezone issues
            const startDateStr = batchData.start_date instanceof Date 
                ? batchData.start_date.toISOString().split('T')[0]
                : String(batchData.start_date);
            const endDateStr = batchData.end_date instanceof Date
                ? batchData.end_date.toISOString().split('T')[0]
                : String(batchData.end_date);
            
            const [startYear, startMonth, startDay] = startDateStr.split('-').map(Number);
            const [endYear, endMonth, endDay] = endDateStr.split('-').map(Number);
            
            const startDateOnly = new Date(startYear, startMonth - 1, startDay); // Month is 0-indexed
            const endDateOnly = new Date(endYear, endMonth - 1, endDay);
            const now = new Date();
            const todayOnly = new Date(now.getFullYear(), now.getMonth(), now.getDate());

            // Debug logging
            logger.info(`Date validation (update) - Input: ${startDateStr}, Parsed: ${startDateOnly.toISOString()}, Today: ${todayOnly.toISOString()}, Comparison: ${startDateOnly < todayOnly}`);

            // For UPDATE operations, we allow past start dates (batches may have already started)
            // Only validate that end_date > start_date
            // The "start date must be in future" rule only applies to CREATE operations
            
            // Get existing batch to check if start date is being changed to a past date
            try {
                const existingBatchResponse = await this.service.getBatchById(id);
                const existingBatch = existingBatchResponse?.data?.batch;
                
                if (existingBatch) {
                    const existingStartDate = new Date(existingBatch.start_date);
                    const existingStartDateOnly = new Date(existingStartDate.getFullYear(), existingStartDate.getMonth(), existingStartDate.getDate());
                    const isStartDateChanged = startDateOnly.getTime() !== existingStartDateOnly.getTime();
                    
                    // Only prevent changing start date to past if it's being changed
                    if (isStartDateChanged && startDateOnly < todayOnly) {
                        logger.error("Cannot change start date to a past date");
                        return res.status(400).json(new asyncError(400, "Cannot change start date to a past date", []));
                    }
                    // If start date is not being changed or is being kept the same, allow it even if it's in the past
                }
                // If we can't fetch existing batch, be lenient and allow the update
            } catch (error) {
                logger.warn(`Could not fetch existing batch for validation: ${error}. Proceeding with lenient validation.`);
            }

            // Always validate that end date is after start date
            if (endDateOnly <= startDateOnly) {
                logger.error("End date must be after start date");
                return res.status(400).json(new asyncError(400, "End date must be after start date", []));
            }
        }

        // Validate max_students if provided
        if (batchData.max_students && (batchData.max_students < 1 || batchData.max_students > 1000)) {
            logger.error("Maximum students must be between 1 and 1000");
            return res.status(400).json(new asyncError(400, "Maximum students must be between 1 and 1000", []));
        }

        const updateBatchResponse = await this.service.updateBatch(id, batchData as IBatch);
        if (!updateBatchResponse?.success) {
            logger.error("Batch could not be updated");
            return res.status(updateBatchResponse.status).json(new asyncError(updateBatchResponse.status, updateBatchResponse.message, []));
        }

        return res.status(updateBatchResponse.status).json(new asyncResponse(updateBatchResponse.status, updateBatchResponse.message, updateBatchResponse.data));
    });

    deleteBatch = asyncHandler(async (req: Request, res: Response): Promise<Response> => {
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
            logger.error("Batch ID is required");
            return res.status(400).json(new asyncError(400, "Batch ID is required", []));
        }

        const deleteBatchResponse = await this.service.deleteBatch(id);
        if (!deleteBatchResponse?.success) {
            logger.error("Batch could not be deleted");
            return res.status(deleteBatchResponse.status).json(new asyncError(deleteBatchResponse.status, deleteBatchResponse.message, []));
        }

        return res.status(deleteBatchResponse.status).json(new asyncResponse(deleteBatchResponse.status, deleteBatchResponse.message, deleteBatchResponse.data));
    });

    getAllBatches = asyncHandler(async (req: Request, res: Response): Promise<Response> => {
        const getAllBatchesResponse = await this.service.getAllBatches();
        if (!getAllBatchesResponse?.success) {
            logger.error("Batches could not be retrieved");
            return res.status(getAllBatchesResponse.status).json(new asyncError(getAllBatchesResponse.status, getAllBatchesResponse.message, []));
        }

        // Extract batches array from the response data
        const batches = getAllBatchesResponse.data?.batches || [];
        return res.status(getAllBatchesResponse.status).json(new asyncResponse(getAllBatchesResponse.status, getAllBatchesResponse.message, batches));
    });

    getBatchesByCourseId = asyncHandler(async (req: Request, res: Response): Promise<Response> => {
        const { courseId } = req.params;

        if (!courseId) {
            logger.error("Course ID is required");
            return res.status(400).json(new asyncError(400, "Course ID is required", []));
        }

        const getBatchesResponse = await this.service.getAllBatchesByCourseId(courseId);
        if (!getBatchesResponse?.success) {
            logger.error("Batches could not be retrieved");
            return res.status(getBatchesResponse.status).json(new asyncError(getBatchesResponse.status, getBatchesResponse.message, []));
        }

        // Extract batches array from the response data
        const batches = getBatchesResponse.data?.batches || [];
        
        console.log("DEBUG: Controller - getBatchesByCourseId - Response batches:", batches);
        console.log("DEBUG: Controller - First batch _id:", batches[0]?._id);
        console.log("DEBUG: Controller - First batch id:", batches[0]?.id);
        
        return res.status(getBatchesResponse.status).json(new asyncResponse(getBatchesResponse.status, getBatchesResponse.message, batches));
    });

    // Batch Schedule CRUD Operations
    createBatchSchedule = asyncHandler(async (req: Request, res: Response): Promise<Response> => {
        const userId = req.User?.userId;
        const scheduleData: IBatchSchedule = req.body;

        console.log("DEBUG: Backend - Received request body:", req.body);
        console.log("DEBUG: Backend - scheduleData:", scheduleData);
        console.log("DEBUG: Backend - userId:", userId);

        if (!req.User) {
            logger.error("User not authenticated");
            return res.status(401).json(new asyncError(401, "User not authenticated", []));
        }

        if (!userId) {
            logger.error("User not authenticated");
            return res.status(401).json(new asyncError(401, "User not authenticated", []));
        }

        // Validate required fields
        if (!scheduleData.batch_id || scheduleData.day_of_week === undefined || !scheduleData.start_time || !scheduleData.end_time) {
            logger.error("Required fields missing: batch_id, day_of_week, start_time, end_time");
            return res.status(400).json(new asyncError(400, "Required fields missing: batch_id, day_of_week, start_time, end_time", []));
        }

        // Validate day_of_week
        if (scheduleData.day_of_week < 0 || scheduleData.day_of_week > 6) {
            logger.error("Day of week must be between 0 (Sunday) and 6 (Saturday)");
            return res.status(400).json(new asyncError(400, "Day of week must be between 0 (Sunday) and 6 (Saturday)", []));
        }

        // Validate time format
        const timeRegex = /^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/;
        if (!timeRegex.test(scheduleData.start_time) || !timeRegex.test(scheduleData.end_time)) {
            logger.error("Time must be in HH:MM format (24-hour)");
            return res.status(400).json(new asyncError(400, "Time must be in HH:MM format (24-hour)", []));
        }

        // Validate end time is after start time
        const [startHour, startMin] = scheduleData.start_time.split(':').map(Number);
        const [endHour, endMin] = scheduleData.end_time.split(':').map(Number);
        const startMinutes = startHour * 60 + startMin;
        const endMinutes = endHour * 60 + endMin;

        if (endMinutes <= startMinutes) {
            logger.error("End time must be after start time");
            return res.status(400).json(new asyncError(400, "End time must be after start time", []));
        }

        const createScheduleResponse = await this.service.createBatchSchedule(userId, scheduleData);
        if (!createScheduleResponse?.success) {
            logger.error("Batch schedule could not be created");
            return res.status(createScheduleResponse.status).json(new asyncError(createScheduleResponse.status, createScheduleResponse.message, []));
        }

        return res.status(createScheduleResponse.status).json(new asyncResponse(createScheduleResponse.status, createScheduleResponse.message, createScheduleResponse.data));
    });

    getBatchScheduleById = asyncHandler(async (req: Request, res: Response): Promise<Response> => {
        const { id } = req.params;

        if (!id) {
            logger.error("Schedule ID is required");
            return res.status(400).json(new asyncError(400, "Schedule ID is required", []));
        }

        const getScheduleResponse = await this.service.getBatchScheduleById(id);
        if (!getScheduleResponse?.success) {
            logger.error("Batch schedule could not be retrieved");
            return res.status(getScheduleResponse.status).json(new asyncError(getScheduleResponse.status, getScheduleResponse.message, []));
        }

        return res.status(getScheduleResponse.status).json(new asyncResponse(getScheduleResponse.status, getScheduleResponse.message, getScheduleResponse.data));
    });

    updateBatchSchedule = asyncHandler(async (req: Request, res: Response): Promise<Response> => {
        const { id } = req.params;
        const userId = req.User?.userId;
        const scheduleData: Partial<IBatchSchedule> = req.body;

        if (!req.User) {
            logger.error("User not authenticated");
            return res.status(401).json(new asyncError(401, "User not authenticated", []));
        }

        if (!userId) {
            logger.error("User not authenticated");
            return res.status(401).json(new asyncError(401, "User not authenticated", []));
        }

        if (!id) {
            logger.error("Schedule ID is required");
            return res.status(400).json(new asyncError(400, "Schedule ID is required", []));
        }

        // Validate day_of_week if provided
        if (scheduleData.day_of_week !== undefined && (scheduleData.day_of_week < 0 || scheduleData.day_of_week > 6)) {
            logger.error("Day of week must be between 0 (Sunday) and 6 (Saturday)");
            return res.status(400).json(new asyncError(400, "Day of week must be between 0 (Sunday) and 6 (Saturday)", []));
        }

        // Validate time format if provided
        const timeRegex = /^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/;
        if (scheduleData.start_time && !timeRegex.test(scheduleData.start_time)) {
            logger.error("Start time must be in HH:MM format (24-hour)");
            return res.status(400).json(new asyncError(400, "Start time must be in HH:MM format (24-hour)", []));
        }

        if (scheduleData.end_time && !timeRegex.test(scheduleData.end_time)) {
            logger.error("End time must be in HH:MM format (24-hour)");
            return res.status(400).json(new asyncError(400, "End time must be in HH:MM format (24-hour)", []));
        }

        // Validate end time is after start time if both are provided
        if (scheduleData.start_time && scheduleData.end_time) {
            const [startHour, startMin] = scheduleData.start_time.split(':').map(Number);
            const [endHour, endMin] = scheduleData.end_time.split(':').map(Number);
            const startMinutes = startHour * 60 + startMin;
            const endMinutes = endHour * 60 + endMin;

            if (endMinutes <= startMinutes) {
                logger.error("End time must be after start time");
                return res.status(400).json(new asyncError(400, "End time must be after start time", []));
            }
        }

        const updateScheduleResponse = await this.service.updateBatchSchedule(id, scheduleData as IBatchSchedule);
        if (!updateScheduleResponse?.success) {
            logger.error("Batch schedule could not be updated");
            return res.status(updateScheduleResponse.status).json(new asyncError(updateScheduleResponse.status, updateScheduleResponse.message, []));
        }

        return res.status(updateScheduleResponse.status).json(new asyncResponse(updateScheduleResponse.status, updateScheduleResponse.message, updateScheduleResponse.data));
    });

    deleteBatchSchedule = asyncHandler(async (req: Request, res: Response): Promise<Response> => {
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
            logger.error("Schedule ID is required");
            return res.status(400).json(new asyncError(400, "Schedule ID is required", []));
        }

        const deleteScheduleResponse = await this.service.deleteBatchSchedule(id);
        if (!deleteScheduleResponse?.success) {
            logger.error("Batch schedule could not be deleted");
            return res.status(deleteScheduleResponse.status).json(new asyncError(deleteScheduleResponse.status, deleteScheduleResponse.message, []));
        }

        return res.status(deleteScheduleResponse.status).json(new asyncResponse(deleteScheduleResponse.status, deleteScheduleResponse.message, deleteScheduleResponse.data));
    });

    getAllBatchSchedules = asyncHandler(async (req: Request, res: Response): Promise<Response> => {
        const getAllSchedulesResponse = await this.service.getAllBatchSchedules();
        if (!getAllSchedulesResponse?.success) {
            logger.error("Batch schedules could not be retrieved");
            return res.status(getAllSchedulesResponse.status).json(new asyncError(getAllSchedulesResponse.status, getAllSchedulesResponse.message, []));
        }

        // Extract schedules array from the response data (now it's directly the array)
        const schedules = getAllSchedulesResponse.data || [];
        return res.status(getAllSchedulesResponse.status).json(new asyncResponse(getAllSchedulesResponse.status, getAllSchedulesResponse.message, schedules));
    });

    getBatchSchedulesByBatchId = asyncHandler(async (req: Request, res: Response): Promise<Response> => {
        const { batchId } = req.params;

        if (!batchId) {
            logger.error("Batch ID is required");
            return res.status(400).json(new asyncError(400, "Batch ID is required", []));
        }

        const getSchedulesResponse = await this.service.getAllBatchSchedulesByBatchId(batchId);
        if (!getSchedulesResponse?.success) {
            logger.error("Batch schedules could not be retrieved");
            return res.status(getSchedulesResponse.status).json(new asyncError(getSchedulesResponse.status, getSchedulesResponse.message, []));
        }

        return res.status(getSchedulesResponse.status).json(new asyncResponse(getSchedulesResponse.status, getSchedulesResponse.message, getSchedulesResponse.data));
    });

    getAvailableStudentsForCourse = asyncHandler(async (req: Request, res: Response): Promise<Response> => {
        const { courseId } = req.params;

        if (!courseId) {
            logger.error("Course ID is required");
            return res.status(400).json(new asyncError(400, "Course ID is required", []));
        }

        const getStudentsResponse = await this.service.getAvailableStudentsForCourse(courseId);
        if (!getStudentsResponse?.success) {
            logger.error("Available students could not be retrieved");
            return res.status(getStudentsResponse.status).json(new asyncError(getStudentsResponse.status, getStudentsResponse.message, []));
        }

        return res.status(getStudentsResponse.status).json(new asyncResponse(getStudentsResponse.status, getStudentsResponse.message, getStudentsResponse.data));
    });

    // Get student schedules for next class calculation
    getStudentSchedules = asyncHandler(async (req: Request, res: Response): Promise<Response> => {
        const userDetails = req.User;
        
        if (!userDetails) {
            logger.error("Student not authenticated");
            return res.status(401).json(new asyncError(401, "Student not authenticated", []));
        }

        console.log('getStudentSchedules controller called for user:', userDetails.userId);
        
        const schedulesResponse = await this.service.getStudentSchedules(userDetails.userId);
        
        console.log('Student schedules service result:', schedulesResponse);
        return res.status(schedulesResponse.status).json(new asyncResponse(schedulesResponse.status, schedulesResponse.message, schedulesResponse.data));
    });

    // Get upcoming meetings for enrolled student
    getUpcomingMeetingsForStudent = asyncHandler(async (req: Request, res: Response): Promise<Response> => {
        const userDetails = req.User;
        
        if (!userDetails) {
            logger.error("Student not authenticated");
            return res.status(401).json(new asyncError(401, "Student not authenticated", []));
        }

        console.log('getUpcomingMeetingsForStudent controller called for user:', userDetails.userId);
        
        const upcomingMeetingsResponse = await this.service.getUpcomingMeetingsForStudent(userDetails.userId);
        
        console.log('Upcoming meetings service result:', upcomingMeetingsResponse);
        return res.status(upcomingMeetingsResponse.status).json(new asyncResponse(upcomingMeetingsResponse.status, upcomingMeetingsResponse.message, upcomingMeetingsResponse.data));
    });

    // Get today's schedules with start and join links
    getTodaySchedules = asyncHandler(async (req: Request, res: Response): Promise<Response> => {
        logger.info("Getting today's schedules");
        
        const getTodaySchedulesResponse = await this.service.getTodaySchedules();
        if (!getTodaySchedulesResponse?.success) {
            logger.error("Today's schedules could not be retrieved");
            return res.status(getTodaySchedulesResponse.status).json(new asyncError(getTodaySchedulesResponse.status, getTodaySchedulesResponse.message, []));
        }

        return res.status(getTodaySchedulesResponse.status).json(new asyncResponse(getTodaySchedulesResponse.status, getTodaySchedulesResponse.message, getTodaySchedulesResponse.data));
    });

    // Manual trigger for testing automation
    triggerAutomation = asyncHandler(async (req: Request, res: Response): Promise<Response> => {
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
            // Import ZoomAutomationService dynamically to avoid circular imports
            const { default: ZoomAutomationService } = await import('@/services/BackgroundAutomation/zoomAutomations.service');
            
            logger.info("Manual automation trigger requested by admin");
            
            // Trigger meeting creation
            await ZoomAutomationService.manualTriggerMeetingCreation();
            
            // Trigger recording fetch
            await ZoomAutomationService.manualTriggerRecordingFetch();
            
            logger.info("Manual automation trigger completed");
            
            return res.status(200).json(new asyncResponse(200, "Automation triggered successfully", { 
                message: "Automation has been manually triggered. Check logs for details.",
                timestamp: new Date().toISOString()
            }));
        } catch (error) {
            logger.error(`Error triggering automation: ${error}`);
            return res.status(500).json(new asyncError(500, "Failed to trigger automation", []));
        }
    });
}

export default new BatchController();
