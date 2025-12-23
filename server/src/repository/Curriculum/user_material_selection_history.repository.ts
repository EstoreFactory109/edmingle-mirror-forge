import logger from "@/utils/logger";
import serviceResponse from "@/utils/serviceResponse";
import UserMaterialSelectionHistory from "@/models/Curriculum/user_material_selection_history.model";
import { Types } from "mongoose";

class UserMaterialSelectionHistoryRepository {

    /**
     * Add a material to the user's selection history for a section
     * @param userId - User ID
     * @param sectionId - Section ID
     * @param materialId - Material ID to add to history
     */
    addToHistory = async (userId: string, sectionId: string, materialId: string) => {
        try {
            if (!Types.ObjectId.isValid(userId) || !Types.ObjectId.isValid(sectionId) || !Types.ObjectId.isValid(materialId)) {
                logger.error("Invalid ID format");
                return new serviceResponse<null>(false, 400, "Invalid ID format", null);
            }

            const userObjectId = new Types.ObjectId(userId);
            const sectionObjectId = new Types.ObjectId(sectionId);
            const materialObjectId = new Types.ObjectId(materialId);

            // Check if this material is already in the history for this user and section
            const existingHistory = await UserMaterialSelectionHistory.findOne({
                userId: userObjectId,
                sectionId: sectionObjectId,
                "selections.materialId": materialObjectId
            });

            if (existingHistory) {
                logger.info(`Material ${materialId} already in history for user ${userId} in section ${sectionId}`);
                return new serviceResponse<any>(true, 200, "Material already in history", existingHistory);
            }

            // Add to history using upsert
            const result = await UserMaterialSelectionHistory.findOneAndUpdate(
                {
                    userId: userObjectId,
                    sectionId: sectionObjectId
                },
                {
                    $push: {
                        selections: {
                            materialId: materialObjectId,
                            selectedAt: new Date()
                        }
                    }
                },
                {
                    new: true,
                    upsert: true
                }
            ).populate({
                path: 'selections.materialId',
                select: 'title type url'
            });

            logger.info(`Added material ${materialId} to history for user ${userId} in section ${sectionId}`);
            return new serviceResponse<any>(true, 201, "Material added to history", result);
        } catch (error: any) {
            logger.error(`Error adding material to history: ${error.message}`);
            return new serviceResponse<null>(false, 500, "Internal server error", null);
        }
    };

    /**
     * Get the selection history for a user in a specific section
     * @param userId - User ID
     * @param sectionId - Section ID
     */
    getHistoryByUserAndSection = async (userId: string, sectionId: string) => {
        try {
            if (!Types.ObjectId.isValid(userId) || !Types.ObjectId.isValid(sectionId)) {
                logger.error("Invalid ID format");
                return new serviceResponse<null>(false, 400, "Invalid ID format", null);
            }

            const history = await UserMaterialSelectionHistory.findOne({
                userId: new Types.ObjectId(userId),
                sectionId: new Types.ObjectId(sectionId)
            }).populate({
                path: 'selections.materialId',
                select: 'title type url description'
            });

            if (!history) {
                return new serviceResponse<any>(true, 200, "No history found", { selections: [] });
            }

            return new serviceResponse<any>(true, 200, "History retrieved successfully", history);
        } catch (error: any) {
            logger.error(`Error retrieving history: ${error.message}`);
            return new serviceResponse<null>(false, 500, "Internal server error", null);
        }
    };

    /**
     * Get all material IDs that the user has already selected in a section
     * @param userId - User ID
     * @param sectionId - Section ID
     */
    getSelectedMaterialIds = async (userId: string, sectionId: string): Promise<string[]> => {
        try {
            if (!Types.ObjectId.isValid(userId) || !Types.ObjectId.isValid(sectionId)) {
                return [];
            }

            const history = await UserMaterialSelectionHistory.findOne({
                userId: new Types.ObjectId(userId),
                sectionId: new Types.ObjectId(sectionId)
            });

            if (!history || !history.selections) {
                return [];
            }

            return history.selections.map(selection => selection.materialId.toString());
        } catch (error: any) {
            logger.error(`Error getting selected material IDs: ${error.message}`);
            return [];
        }
    };

    /**
     * Remove a material from the user's selection history (for admin to fix mistakes)
     * @param userId - User ID
     * @param sectionId - Section ID
     * @param materialId - Material ID to remove
     */
    removeFromHistory = async (userId: string, sectionId: string, materialId: string) => {
        try {
            if (!Types.ObjectId.isValid(userId) || !Types.ObjectId.isValid(sectionId) || !Types.ObjectId.isValid(materialId)) {
                logger.error("Invalid ID format");
                return new serviceResponse<null>(false, 400, "Invalid ID format", null);
            }

            const result = await UserMaterialSelectionHistory.findOneAndUpdate(
                {
                    userId: new Types.ObjectId(userId),
                    sectionId: new Types.ObjectId(sectionId)
                },
                {
                    $pull: {
                        selections: { materialId: new Types.ObjectId(materialId) }
                    }
                },
                { new: true }
            ).populate({
                path: 'selections.materialId',
                select: 'title type url'
            });

            if (!result) {
                return new serviceResponse<null>(false, 404, "History not found", null);
            }

            logger.info(`Removed material ${materialId} from history for user ${userId} in section ${sectionId}`);
            return new serviceResponse<any>(true, 200, "Material removed from history", result);
        } catch (error: any) {
            logger.error(`Error removing material from history: ${error.message}`);
            return new serviceResponse<null>(false, 500, "Internal server error", null);
        }
    };

    /**
     * Get all selection histories for a specific section (admin view)
     * @param sectionId - Section ID
     */
    getHistoriesBySection = async (sectionId: string) => {
        try {
            if (!Types.ObjectId.isValid(sectionId)) {
                logger.error("Invalid section ID format");
                return new serviceResponse<null>(false, 400, "Invalid section ID format", null);
            }

            const histories = await UserMaterialSelectionHistory.find({
                sectionId: new Types.ObjectId(sectionId)
            })
            .populate({
                path: 'userId',
                select: 'first_name last_name email'
            })
            .populate({
                path: 'selections.materialId',
                select: 'title type url'
            })
            .sort({ updatedAt: -1 });

            return new serviceResponse<any>(true, 200, "Histories retrieved successfully", histories);
        } catch (error: any) {
            logger.error(`Error retrieving histories by section: ${error.message}`);
            return new serviceResponse<null>(false, 500, "Internal server error", null);
        }
    };

    /**
     * Admin: Change a user's current material selection
     * This removes the current selection from history and adds the new one
     * @param userId - User ID
     * @param sectionId - Section ID
     * @param oldMaterialId - Material ID to remove from current selection
     * @param newMaterialId - Material ID to set as new selection
     */
    adminChangeMaterialSelection = async (
        userId: string, 
        sectionId: string, 
        oldMaterialId: string, 
        newMaterialId: string
    ) => {
        try {
            if (!Types.ObjectId.isValid(userId) || !Types.ObjectId.isValid(sectionId) || 
                !Types.ObjectId.isValid(oldMaterialId) || !Types.ObjectId.isValid(newMaterialId)) {
                logger.error("Invalid ID format");
                return new serviceResponse<null>(false, 400, "Invalid ID format", null);
            }

            // Remove old material from history
            await this.removeFromHistory(userId, sectionId, oldMaterialId);

            // Add new material to history
            await this.addToHistory(userId, sectionId, newMaterialId);

            logger.info(`Admin changed selection for user ${userId} in section ${sectionId}: ${oldMaterialId} -> ${newMaterialId}`);
            return new serviceResponse<any>(true, 200, "Material selection changed successfully", {
                oldMaterialId,
                newMaterialId
            });
        } catch (error: any) {
            logger.error(`Error changing material selection: ${error.message}`);
            return new serviceResponse<null>(false, 500, "Internal server error", null);
        }
    };
}

export default UserMaterialSelectionHistoryRepository;

