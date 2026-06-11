import MandatoryInfoRepository from "@/repository/Users/mandatoryInfo.repository";
import logger from "@/utils/logger";
import serviceResponse from "@/utils/serviceResponse";
import { IStudentExtraInfo } from "@/Types/Models.Types";

class MandatoryInfoService {
    private repository: MandatoryInfoRepository;
    
    constructor(repository: MandatoryInfoRepository) {
        this.repository = repository;
    }
    
    updateMandatoryInfoService = async (email: string, phone: string, pregnancy_stage: string, trimester?: string, due_date?: string, extraInfo?: IStudentExtraInfo) => {
        try {
            // Validate inputs
            if (!email || !phone || !pregnancy_stage) {
                logger.error("Missing required fields for mandatory info update");
                return new serviceResponse<null>(false, 400, "Email, phone, and pregnancy stage are required", null);
            }
            
            // Validate pregnancy stage values
            const validPregnancyStages = ['Trying to Conceive', 'Pregnant', 'After Birth'];
            if (!validPregnancyStages.includes(pregnancy_stage)) {
                logger.error("Invalid pregnancy stage value: " + pregnancy_stage);
                return new serviceResponse<null>(false, 400, "Invalid pregnancy stage value", null);
            }
            
            // Validate trimester if pregnancy stage is "Pregnant"
            if (pregnancy_stage === 'Pregnant') {
                if (!trimester) {
                    logger.error("Trimester is required when pregnancy stage is Pregnant");
                    return new serviceResponse<null>(false, 400, "Trimester is required when pregnancy stage is Pregnant", null);
                }
                
                const validTrimesterValues = ['1st', '2nd', '3rd'];
                if (!validTrimesterValues.includes(trimester)) {
                    logger.error("Invalid trimester value: " + trimester);
                    return new serviceResponse<null>(false, 400, "Invalid trimester value", null);
                }
            }
            
            // Call repository to update the user information
            return await this.repository.updateMandatoryInfo(email, phone, pregnancy_stage, trimester, due_date, extraInfo);
            
        } catch (error) {
            logger.error(`Error in updateMandatoryInfoService: ${error}`);
            return new serviceResponse<null>(false, 500, "Error updating mandatory information", null);
        }
    }
}

export default MandatoryInfoService;
