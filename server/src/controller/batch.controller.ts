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

    // Student self-service time-slot selection. The student is taken from the
    // token, never the body — see BatchRepository.joinBatch for the rules.
    joinBatch = asyncHandler(async (req: Request, res: Response): Promise<Response> => {
        const { batchId } = req.params;
        const userId = req.User?.userId;

        if (!userId) {
            logger.error("User not authenticated");
            return res.status(401).json(new asyncError(401, "User not authenticated", []));
        }

        if (!batchId) {
            logger.error("Batch ID is required");
            return res.status(400).json(new asyncError(400, "Batch ID is required", []));
        }

        const joinResponse = await this.service.joinBatch(userId, batchId);
        if (!joinResponse?.success) {
            logger.error(`Batch could not be joined: ${joinResponse.message}`);
            return res.status(joinResponse.status).json(new asyncError(joinResponse.status, joinResponse.message, []));
        }

        return res.status(joinResponse.status).json(new asyncResponse(joinResponse.status, joinResponse.message, joinResponse.data));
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

    // Get all students from all batches of a course
    getAllStudentsByCourse = asyncHandler(async (req: Request, res: Response): Promise<Response> => {
        const { courseId } = req.params;

        if (!courseId) {
            logger.error("Course ID is required");
            return res.status(400).json(new asyncError(400, "Course ID is required", []));
        }

        const getStudentsResponse = await this.service.getAllStudentsByCourse(courseId);
        if (!getStudentsResponse?.success) {
            logger.error("Students could not be retrieved");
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
            // Import ZoomAutomationService dynamically to avoid circular imports
            const { default: ZoomAutomationService } = await import('@/services/BackgroundAutomation/zoomAutomations.service');
            
            logger.info("Manual Zoom links cleanup triggered by admin");
            
            // Trigger cleanup
            await ZoomAutomationService.manualTriggerClearZoomLinks();
            
            logger.info("Manual Zoom links cleanup completed");
            
            return res.status(200).json(new asyncResponse(200, "Zoom links cleanup triggered successfully", { 
                message: "Zoom meeting links have been cleared from all batches. Check logs for details.",
                timestamp: new Date().toISOString()
            }));
        } catch (error) {
            logger.error(`Error triggering Zoom links cleanup: ${error}`);
            return res.status(500).json(new asyncError(500, "Failed to trigger Zoom links cleanup", []));
        }
    });

    // TEST: Get conflicting batches (no auth required)
    getConflictingBatches = asyncHandler(async (req: Request, res: Response): Promise<Response> => {
        try {
            const result = await BatchRepository.getConflictingBatches();
            
            if (result.success) {
                return res.status(200).json(new asyncResponse(200, result.message, result.data));
            } else {
                return res.status(500).json(new asyncError(500, result.message || "Failed to get conflicting batches", []));
            }
        } catch (error) {
            logger.error(`Error getting conflicting batches: ${error}`);
            return res.status(500).json(new asyncError(500, "Failed to get conflicting batches", []));
        }
    });

    // TEMPORARY: Update emails for all batches and schedules (no auth required)
    updateEmailsForBatchesAndSchedules = asyncHandler(async (req: Request, res: Response): Promise<Response> => {
        try {
            // Import ZoomAutomationService dynamically to avoid circular imports
            const { default: ZoomAutomationService } = await import('@/services/BackgroundAutomation/zoomAutomations.service');
            
            logger.info("Email update for batches and schedules triggered");
            
            // Trigger email update
            const result = await ZoomAutomationService.updateEmailsForAllBatchesAndSchedules();
            
            logger.info("Email update completed");
            
            if (result.success) {
                return res.status(200).json(new asyncResponse(200, result.message, { 
                    stats: result.stats,
                    timestamp: new Date().toISOString()
                }));
            } else {
                return res.status(500).json(new asyncError(500, result.message, []));
            }
        } catch (error) {
            logger.error(`Error updating emails: ${error}`);
            return res.status(500).json(new asyncError(500, "Failed to update emails", []));
        }
    });

    // Get automation status (admin only)
    getAutomationStatus = asyncHandler(async (req: Request, res: Response): Promise<Response> => {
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
            
            const status = ZoomAutomationService.getStatus();
            
            return res.status(200).json(new asyncResponse(200, "Automation status retrieved successfully", status));
        } catch (error) {
            logger.error(`Error getting automation status: ${error}`);
            return res.status(500).json(new asyncError(500, "Failed to get automation status", []));
        }
    });

    // Get finished meetings without recordings for manual fetch
    getFinishedMeetingsWithoutRecordings = asyncHandler(async (req: Request, res: Response): Promise<Response> => {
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

        const response = await this.service.getFinishedMeetingsWithoutRecordings();
        if (!response?.success) {
            logger.error("Finished meetings could not be retrieved");
            return res.status(response.status).json(new asyncError(response.status, response.message, []));
        }

        return res.status(response.status).json(new asyncResponse(response.status, response.message, response.data));
    });

    // Manually fetch recording for a batch
    manuallyFetchRecording = asyncHandler(async (req: Request, res: Response): Promise<Response> => {
        const userId = req.User?.userId;
        const { batchId } = req.params;

        if (!req.User) {
            logger.error("User not authenticated");
            return res.status(401).json(new asyncError(401, "User not authenticated", []));
        }

        if (!userId) {
            logger.error("User not authenticated");
            return res.status(401).json(new asyncError(401, "User not authenticated", []));
        }

        if (!batchId) {
            logger.error("Batch ID is required");
            return res.status(400).json(new asyncError(400, "Batch ID is required", []));
        }

        // Check if user is admin
        const user = await Profile.findById(userId);
        if (!user || user.role !== "admin") {
            logger.error("User is not an admin");
            return res.status(403).json(new asyncError(403, "Admin access required", []));
        }

        try {
            // Get batch details
            const batchResponse = await this.service.getBatchById(batchId);
            if (!batchResponse?.success || !batchResponse.data) {
                logger.error("Batch not found");
                return res.status(404).json(new asyncError(404, "Batch not found", []));
            }

            // getBatchById returns { batch: ... }, so we need to access .batch
            const batch = (batchResponse.data as any)?.batch || batchResponse.data;

            if (!batch) {
                logger.error("Batch data is null or undefined");
                return res.status(404).json(new asyncError(404, "Batch data not found", []));
            }

            logger.info(`Fetching recording for batch ${batchId}, zoom_meeting_id: ${batch.zoom_meeting_id || 'NOT SET'}`);

            // Check if batch has zoom_meeting_id
            if (!batch.zoom_meeting_id) {
                logger.error(`Batch ${batchId} does not have a Zoom meeting ID`);
                return res.status(400).json(new asyncError(400, "Batch does not have a Zoom meeting ID", []));
            }

            // With the new recordings array, we add recordings instead of replacing
            const existingRecordingsCount = batch.recordings?.length || 0;
            if (existingRecordingsCount > 0) {
                logger.info(`Batch ${batchId} already has ${existingRecordingsCount} recording(s), will add new recording to array`);
            }

            // Import ZoomService dynamically
            const { default: ZoomService } = await import('@/services/zoom/zoom.service');
            
            // Get access token
            const tokenResponse = await ZoomService.getAccessToken();
            if (!tokenResponse?.success || !tokenResponse.data?.access_token) {
                logger.error("Failed to get Zoom access token");
                return res.status(500).json(new asyncError(500, "Failed to get Zoom access token", []));
            }

            // Fetch the recording
            const recordingResponse = await ZoomService.getZoomMeetingRecordingLink(
                batch.zoom_meeting_id,
                tokenResponse.data.access_token,
                batchId
            );

            if (recordingResponse?.success) {
                logger.info(`Successfully fetched recording for batch ${batchId}`);
                return res.status(200).json(new asyncResponse(200, "Recording fetched successfully", {
                    message: "Recording has been fetched and saved",
                    recordingUrl: recordingResponse.data
                }));
            } else {
                logger.error(`Failed to fetch recording: ${recordingResponse?.message}`);
                return res.status(recordingResponse?.status || 500).json(
                    new asyncError(recordingResponse?.status || 500, recordingResponse?.message || "Failed to fetch recording", [])
                );
            }
        } catch (error) {
            logger.error(`Error manually fetching recording: ${error}`);
            return res.status(500).json(new asyncError(500, "Failed to fetch recording", []));
        }
    });
}

export default new BatchController();
