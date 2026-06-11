import asyncHandler from "@/utils/asynchandler";
import asyncResponse from "@/utils/asyncResponse";
import asyncError from "@/utils/asyncError";
import { Request, Response } from "express";
import MandatoryInfoService from "@/services/Users/mandatoryInfo.service";
import MandatoryInfoRepository from "@/repository/Users/mandatoryInfo.repository";
import logger from "@/utils/logger";

class MandatoryInfoController {
    private repository = new MandatoryInfoRepository();
    private service = new MandatoryInfoService(this.repository);
    
    updateMandatoryInfo = asyncHandler(async (req: Request, res: Response): Promise<Response> => {
        const { email, phone, pregnancy_stage, trimester, due_date, address, pincode, medical_conditions, work_profession, current_pregnancy_week }: { email: string, phone: string, pregnancy_stage: string, trimester?: string, due_date?: string, address?: string, pincode?: string, medical_conditions?: string, work_profession?: string, current_pregnancy_week?: number } = req.body;

        // Validate required fields
        if (!email || !phone || !pregnancy_stage) {
            logger.error("Missing required fields: email, phone, or pregnancy_stage");
            return res.status(400).json(new asyncError(400, "Email, phone, and pregnancy stage are required", []));
        }

        const extraInfo = { address, pincode, medical_conditions, work_profession, current_pregnancy_week };

        // Call service to update mandatory info
        const updateResponse = await this.service.updateMandatoryInfoService(email, phone, pregnancy_stage, trimester, due_date, extraInfo);
        
        if (!updateResponse?.success) {
            logger.error("Failed to update mandatory info");
            return res.status(updateResponse.status).json(new asyncError(updateResponse.status, updateResponse.message, []));
        }
        
        return res.status(updateResponse.status).json(new asyncResponse(updateResponse.status, updateResponse.message, updateResponse.data));
    });
}

export default new MandatoryInfoController();
