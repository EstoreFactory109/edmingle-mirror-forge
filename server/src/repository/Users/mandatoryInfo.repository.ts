import { IMandatoryInfoRepository } from "@/Types/repository.Types";
import logger from "@/utils/logger";
import serviceResponse from "@/utils/serviceResponse";
import Profile from "@/models/Profile/profile.model";

class MandatoryInfoRepository implements IMandatoryInfoRepository {
    
    updateMandatoryInfo = async (email: string, phone: string, pregnancy_stage: string, trimester?: string, due_date?: string) => {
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

            // Update the user profile
            const updatedUser = await Profile.findByIdAndUpdate(
                user._id,
                updateData,
                { new: true, runValidators: true }
            ).select('_id email first_name last_name phone pregnancy_stage trimester due_date role verified');
            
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
