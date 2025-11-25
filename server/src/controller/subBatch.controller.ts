import SubBatchService from "@/services/Batch/subBatch.service";
import SubBatchRepository from "@/repository/batch/subBatch.repository";
import logger from "@/utils/logger";
import { Request, Response } from "express";
import "@/Types/requests.d";
import asyncHandler from "@/utils/asynchandler";
import asyncError from "@/utils/asyncError";
import asyncResponse from "@/utils/asyncResponse";
import { ISubBatch } from "@/Types/Models.Types";

class SubBatchController {
    private repository = SubBatchRepository;
    private service = new SubBatchService(this.repository);

    // SubBatch CRUD Operations
    createSubBatch = asyncHandler(async (req: Request, res: Response): Promise<Response> => {
        const userId = req.User?.userId;
        const subBatchData: ISubBatch = req.body;

        if (!req.User) {
            logger.error("User not authenticated");
            return res.status(401).json(new asyncError(401, "User not authenticated", []));
        }

        if (!userId) {
            logger.error("User not authenticated");
            return res.status(401).json(new asyncError(401, "User not authenticated", []));
        }

        // Validate required fields
        if (!subBatchData.batchId || !subBatchData.startDate || !subBatchData.endDate) {
            logger.error("Required fields missing: batchId, startDate, endDate");
            return res.status(400).json(new asyncError(400, "Required fields missing: batchId, startDate, endDate", []));
        }

        // Validate dates - Parse date string directly to avoid timezone issues
        const startDateStr = subBatchData.startDate instanceof Date 
            ? subBatchData.startDate.toISOString().split('T')[0]
            : String(subBatchData.startDate);
        const endDateStr = subBatchData.endDate instanceof Date
            ? subBatchData.endDate.toISOString().split('T')[0]
            : String(subBatchData.endDate);
        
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

        // Validate studentId array if provided
        if (subBatchData.studentId && !Array.isArray(subBatchData.studentId)) {
            logger.error("studentId must be an array");
            return res.status(400).json(new asyncError(400, "studentId must be an array", []));
        }

        const createSubBatchResponse = await this.service.createSubBatch(userId, subBatchData);
        if (!createSubBatchResponse?.success) {
            logger.error("SubBatch could not be created");
            return res.status(createSubBatchResponse.status).json(new asyncError(createSubBatchResponse.status, createSubBatchResponse.message, []));
        }

        return res.status(createSubBatchResponse.status).json(new asyncResponse(createSubBatchResponse.status, createSubBatchResponse.message, createSubBatchResponse.data));
    });

    getSubBatchById = asyncHandler(async (req: Request, res: Response): Promise<Response> => {
        const { id } = req.params;

        if (!id) {
            logger.error("SubBatch ID is required");
            return res.status(400).json(new asyncError(400, "SubBatch ID is required", []));
        }

        const getSubBatchResponse = await this.service.getSubBatchById(id);
        if (!getSubBatchResponse?.success) {
            logger.error("SubBatch could not be retrieved");
            return res.status(getSubBatchResponse.status).json(new asyncError(getSubBatchResponse.status, getSubBatchResponse.message, []));
        }

        return res.status(getSubBatchResponse.status).json(new asyncResponse(getSubBatchResponse.status, getSubBatchResponse.message, getSubBatchResponse.data));
    });

    getAllSubBatches = asyncHandler(async (req: Request, res: Response): Promise<Response> => {
        const getAllSubBatchesResponse = await this.service.getAllSubBatches();
        if (!getAllSubBatchesResponse?.success) {
            logger.error("SubBatches could not be retrieved");
            return res.status(getAllSubBatchesResponse.status).json(new asyncError(getAllSubBatchesResponse.status, getAllSubBatchesResponse.message, []));
        }

        // Extract subBatches array from the response data
        const subBatches = getAllSubBatchesResponse.data?.subBatches || [];
        return res.status(getAllSubBatchesResponse.status).json(new asyncResponse(getAllSubBatchesResponse.status, getAllSubBatchesResponse.message, subBatches));
    });

    getSubBatchesByBatchId = asyncHandler(async (req: Request, res: Response): Promise<Response> => {
        const { batchId } = req.params;

        if (!batchId) {
            logger.error("Batch ID is required");
            return res.status(400).json(new asyncError(400, "Batch ID is required", []));
        }

        const getSubBatchesResponse = await this.service.getSubBatchesByBatchId(batchId);
        if (!getSubBatchesResponse?.success) {
            logger.error("SubBatches could not be retrieved");
            return res.status(getSubBatchesResponse.status).json(new asyncError(getSubBatchesResponse.status, getSubBatchesResponse.message, []));
        }

        // Extract subBatches array from the response data
        const subBatches = getSubBatchesResponse.data?.subBatches || [];
        return res.status(getSubBatchesResponse.status).json(new asyncResponse(getSubBatchesResponse.status, getSubBatchesResponse.message, subBatches));
    });

    updateSubBatch = asyncHandler(async (req: Request, res: Response): Promise<Response> => {
        const { id } = req.params;
        const userId = req.User?.userId;
        const subBatchData: Partial<ISubBatch> = req.body;

        if (!req.User) {
            logger.error("User not authenticated");
            return res.status(401).json(new asyncError(401, "User not authenticated", []));
        }

        if (!userId) {
            logger.error("User not authenticated");
            return res.status(401).json(new asyncError(401, "User not authenticated", []));
        }

        if (!id) {
            logger.error("SubBatch ID is required");
            return res.status(400).json(new asyncError(400, "SubBatch ID is required", []));
        }

        // Validate dates if provided
        if (subBatchData.startDate && subBatchData.endDate) {
            // Parse date string directly to avoid timezone issues
            const startDateStr = subBatchData.startDate instanceof Date 
                ? subBatchData.startDate.toISOString().split('T')[0]
                : String(subBatchData.startDate);
            const endDateStr = subBatchData.endDate instanceof Date
                ? subBatchData.endDate.toISOString().split('T')[0]
                : String(subBatchData.endDate);
            
            const [startYear, startMonth, startDay] = startDateStr.split('-').map(Number);
            const [endYear, endMonth, endDay] = endDateStr.split('-').map(Number);
            
            const startDateOnly = new Date(startYear, startMonth - 1, startDay); // Month is 0-indexed
            const endDateOnly = new Date(endYear, endMonth - 1, endDay);
            const now = new Date();
            const todayOnly = new Date(now.getFullYear(), now.getMonth(), now.getDate());

            // Debug logging
            logger.info(`Date validation (update) - Input: ${startDateStr}, Parsed: ${startDateOnly.toISOString()}, Today: ${todayOnly.toISOString()}, Comparison: ${startDateOnly < todayOnly}`);

            // For UPDATE operations, we allow past start dates (subBatches may have already started)
            // Only validate that end_date > start_date
            // The "start date must be in future" rule only applies to CREATE operations
            
            // Get existing subBatch to check if start date is being changed to a past date
            try {
                const existingSubBatchResponse = await this.service.getSubBatchById(id);
                const existingSubBatch = existingSubBatchResponse?.data?.subBatch;
                
                if (existingSubBatch) {
                    const existingStartDate = new Date(existingSubBatch.startDate);
                    const existingStartDateOnly = new Date(existingStartDate.getFullYear(), existingStartDate.getMonth(), existingStartDate.getDate());
                    const isStartDateChanged = startDateOnly.getTime() !== existingStartDateOnly.getTime();
                    
                    // Only prevent changing start date to past if it's being changed
                    if (isStartDateChanged && startDateOnly < todayOnly) {
                        logger.error("Cannot change start date to a past date");
                        return res.status(400).json(new asyncError(400, "Cannot change start date to a past date", []));
                    }
                    // If start date is not being changed or is being kept the same, allow it even if it's in the past
                }
                // If we can't fetch existing subBatch, be lenient and allow the update
            } catch (error) {
                logger.warn(`Could not fetch existing subBatch for validation: ${error}. Proceeding with lenient validation.`);
            }

            // Always validate that end date is after start date
            if (endDateOnly <= startDateOnly) {
                logger.error("End date must be after start date");
                return res.status(400).json(new asyncError(400, "End date must be after start date", []));
            }
        }

        // Validate studentId array if provided
        if (subBatchData.studentId && !Array.isArray(subBatchData.studentId)) {
            logger.error("studentId must be an array");
            return res.status(400).json(new asyncError(400, "studentId must be an array", []));
        }

        const updateSubBatchResponse = await this.service.updateSubBatch(id, subBatchData);
        if (!updateSubBatchResponse?.success) {
            logger.error("SubBatch could not be updated");
            return res.status(updateSubBatchResponse.status).json(new asyncError(updateSubBatchResponse.status, updateSubBatchResponse.message, []));
        }

        return res.status(updateSubBatchResponse.status).json(new asyncResponse(updateSubBatchResponse.status, updateSubBatchResponse.message, updateSubBatchResponse.data));
    });

    deleteSubBatch = asyncHandler(async (req: Request, res: Response): Promise<Response> => {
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
            logger.error("SubBatch ID is required");
            return res.status(400).json(new asyncError(400, "SubBatch ID is required", []));
        }

        const deleteSubBatchResponse = await this.service.deleteSubBatch(id);
        if (!deleteSubBatchResponse?.success) {
            logger.error("SubBatch could not be deleted");
            return res.status(deleteSubBatchResponse.status).json(new asyncError(deleteSubBatchResponse.status, deleteSubBatchResponse.message, []));
        }

        return res.status(deleteSubBatchResponse.status).json(new asyncResponse(deleteSubBatchResponse.status, deleteSubBatchResponse.message, deleteSubBatchResponse.data));
    });
}

export default new SubBatchController();

