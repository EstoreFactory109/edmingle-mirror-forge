import { IMandatoryInfoRepository } from "@/Types/repository.Types";
import { IStudentExtraInfo } from "@/Types/Models.Types";
import logger from "@/utils/logger";
import serviceResponse from "@/utils/serviceResponse";
import Profile from "@/models/Profile/profile.model";

class MandatoryInfoRepository implements IMandatoryInfoRepository {
    
    updateMandatoryInfo = async (email: string, phone: string, pregnancy_stage: string, trimester?: string, due_date?: string, extraInfo?: IStudentExtraInfo) => {
        try {
            // Find the user by email
            const user = await Profile.findOne({ email: email });
            
            if (!user) {
                logger.error("User not found with email: " + email);
                return new serviceResponse<null>(false, 404, "User not found", null);
            }
            
            // Update the user's phone number, pregnancy stage, and set verified to true
            // Users who complete mandatory info have verified their identity
            const updateData: any = {
                phone: phone,
                pregnancy_stage: pregnancy_stage,
                verified: true // Set verified to true when mandatory info is completed
            };
            
            // Only add trimester if pregnancy_stage is "Pregnant"
            if (pregnancy_stage === 'Pregnant' && trimester) {
                updateData.trimester = trimester;
            } else {
                // If not pregnant, remove trimester field
                updateData.trimester = undefined;
            }

            // Only add due_date if pregnancy_stage is "Pregnant"
            if (pregnancy_stage === 'Pregnant' && due_date) {
                updateData.due_date = due_date;
            } else {
                // If not pregnant, clear due_date
                updateData.due_date = undefined;
            }

            // Additional signup details (set only when provided).
            if (extraInfo) {
                if (extraInfo.address !== undefined) updateData.address = extraInfo.address;
                if (extraInfo.pincode !== undefined) updateData.pincode = extraInfo.pincode;
                if (extraInfo.medical_conditions !== undefined) updateData.medical_conditions = extraInfo.medical_conditions;
                if (extraInfo.work_profession !== undefined) updateData.work_profession = extraInfo.work_profession;
            }
            // current_pregnancy_week is pregnancy-specific.
            if (pregnancy_stage === 'Pregnant' && extraInfo?.current_pregnancy_week != null) {
                updateData.current_pregnancy_week = extraInfo.current_pregnancy_week;
            } else {
                updateData.current_pregnancy_week = undefined;
            }

            // Update the user profile
            const updatedUser = await Profile.findByIdAndUpdate(
                user._id,
                updateData,
                { new: true, runValidators: true }
            ).select('_id email first_name last_name phone pregnancy_stage trimester due_date address pincode medical_conditions work_profession current_pregnancy_week role verified');
            
            if (!updatedUser) {
                logger.error("Failed to update user mandatory info");
                return new serviceResponse<null>(false, 500, "Failed to update user information", null);
            }
            
            logger.info(`Updated mandatory info for user: ${email}`);
            return new serviceResponse<any>(true, 200, "Mandatory information updated successfully", updatedUser);
            
        } catch (error) {
            logger.error(`Error in updateMandatoryInfo repository: ${error}`);
            return new serviceResponse<null>(false, 500, "Internal server error", null);
        }
    }
}

export default MandatoryInfoRepository;
