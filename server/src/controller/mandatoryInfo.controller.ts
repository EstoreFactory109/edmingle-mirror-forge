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
        const { phone, pregnancy_stage, trimester, due_date, address, pincode, medical_conditions, work_profession, current_pregnancy_week }: { phone: string, pregnancy_stage: string, trimester?: string, due_date?: string, address?: string, pincode?: string, medical_conditions?: string, work_profession?: string, current_pregnancy_week?: number } = req.body;

        // SECURITY: the account to update is the authenticated user (from the
        // verified token), never a caller-supplied email. This prevents anyone
        // from overwriting another user's phone/profile by passing their email.
        const email = req.User?.email;
        if (!email) {
            logger.error("Authenticated user has no email on token");
            return res.status(401).json(new asyncError(401, "Authentication required", []));
        }

        // Validate required fields
        if (!phone || !pregnancy_stage) {
            logger.error("Missing required fields: phone or pregnancy_stage");
            return res.status(400).json(new asyncError(400, "Phone and pregnancy stage are required", []));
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
