import { ICurriculumMaterialRepository } from "@/Types/repository.Types";
import logger from "@/utils/logger";
import serviceResponse from "@/utils/serviceResponse";
import CurriculumMaterial from "@/models/Curriculum/curriculum_materials.model";
import CurriculumSection from "@/models/Curriculum/curriculum_sections.model";
import { Types } from "mongoose";
import User from "@/models/Profile/profile.model";

class CurriculumMaterialRepository implements ICurriculumMaterialRepository {

    createMaterial = async (userId: string,section_id: string, title: string, type: string = 'other', description?: string, url?: string, content?: string, is_required: boolean = false, material_order: number = 0, display: string = 'all', automate?: boolean, schedule_date?: Date) => {
        try {
            const getUser = await User.findById(userId).select("role");
            if(!getUser){
                logger.error("User not found");
                return new serviceResponse<null>(false, 404, "User not found", null);
            }
            if(getUser.role !== "admin" && getUser.role !== "trainer"){
                logger.error("User is not an admin or trainer");
                return new serviceResponse<null>(false, 403, "User is not authorized to update materials", null);
            }
            if (!Types.ObjectId.isValid(section_id)) {
                logger.error("Invalid section ID format");
                return new serviceResponse<null>(false, 400, "Invalid section ID format", null);
            }

            // Check if section exists
            const section = await CurriculumSection.findById(section_id);
            if (!section) {
                logger.error(`Curriculum section not found with ID: ${section_id}`);
                return new serviceResponse<null>(false, 404, "Curriculum section not found", null);
            }

            // Validate material type
            const validTypes = ['video', 'document', 'quiz', 'assignment', 'reading', 'exercise', 'other'];
            if (!validTypes.includes(type)) {
                logger.error(`Invalid material type: ${type}`);
                return new serviceResponse<null>(false, 400, "Invalid material type", null);
            }

            // If no material_order provided, get the next order
            if (material_order === 0) {
                const lastMaterial = await CurriculumMaterial.findOne({ section_id: new Types.ObjectId(section_id) })
                    .sort({ material_order: -1 });
                material_order = lastMaterial ? lastMaterial.material_order + 1 : 1;
            }

            // If section has monthly_schedule automation, set automate to true
            let shouldAutomate = automate !== undefined ? automate : false;
            let materialScheduleDate = schedule_date || undefined;
            
            if (section.automation && section.automation_type === 'monthly_schedule') {
                shouldAutomate = true;
                // For monthly_schedule, we don't need schedule_date (we use user_display_dates instead)
                // But the model requires it when automate is true, so set a default far future date
                if (!materialScheduleDate) {
                    // Set to a far future date (e.g., 10 years from now) as a placeholder
                    // The actual scheduling is done via user_display_dates
                    materialScheduleDate = new Date();
                    materialScheduleDate.setFullYear(materialScheduleDate.getFullYear() + 10);
                }
                logger.info(`[Monthly Schedule] Setting automate: true for new material in section ${section_id} with monthly_schedule`);
            }

            const material = await CurriculumMaterial.create({
                section_id: new Types.ObjectId(section_id),
                title,
                description,
                type,
                url,
                content,
                is_required,
                material_order,
                display,
                automate: shouldAutomate,
                schedule_date: materialScheduleDate
            });

            if (!material) {
                logger.error("Curriculum material could not be created");
                return new serviceResponse<null>(false, 400, "Curriculum material could not be created", null);
            }

            // Update section materials array
            await CurriculumSection.findByIdAndUpdate(
                section_id,
                { $push: { materials: material._id } }
            );

            logger.info(`Curriculum material created successfully with ID: ${material._id}`);
            return new serviceResponse<any>(true, 201, "Curriculum material created successfully", material);
        } catch (error: any) {
            logger.error(`Error creating curriculum material: ${error.message}`);
            return new serviceResponse<null>(false, 500, "Internal server error", null);
        }
    }

    getMaterialById = async (id: string) => {
        try {
            if (!Types.ObjectId.isValid(id)) {
                logger.error("Invalid material ID format");
                return new serviceResponse<null>(false, 400, "Invalid material ID format", null);
            }

            const material = await CurriculumMaterial.findById(id)
                .populate('section_id', 'name curriculum_id')
                .populate('user_display_dates.user_id', 'first_name last_name email');

            if (!material) {
                logger.error(`Curriculum material not found with ID: ${id}`);
                return new serviceResponse<null>(false, 404, "Curriculum material not found", null);
            }

            return new serviceResponse<any>(true, 200, "Curriculum material retrieved successfully", material);
        } catch (error: any) {
            logger.error(`Error retrieving curriculum material: ${error.message}`);
            return new serviceResponse<null>(false, 500, "Internal server error", null);
        }
    }

    getMaterialsBySectionId = async (section_id: string) => {
        try {
            if (!Types.ObjectId.isValid(section_id)) {
                logger.error("Invalid section ID format");
                return new serviceResponse<null>(false, 400, "Invalid section ID format", null);
            }

            const materials = await CurriculumMaterial.find({ section_id: new Types.ObjectId(section_id) })
                .populate('user_display_dates.user_id', 'first_name last_name email')
                .sort({ material_order: 1 });

            return new serviceResponse<any>(true, 200, "Curriculum materials retrieved successfully", materials);
        } catch (error: any) {
            logger.error(`Error retrieving curriculum materials: ${error.message}`);
            return new serviceResponse<null>(false, 500, "Internal server error", null);
        }
    }

    updateMaterial = async (id: string, userId: string, updateData: any) => {
        try {
            const getUser = await User.findById(userId).select("role");
            if(!getUser){
                logger.error("User not found");
                return new serviceResponse<null>(false, 404, "User not found", null);
            }
            if(getUser.role !== "admin" && getUser.role !== "trainer"){
                logger.error("User is not an admin or trainer");
                return new serviceResponse<null>(false, 403, "User is not authorized to update materials", null);
            }
            if (!Types.ObjectId.isValid(id)) {
                logger.error("Invalid material ID format");
                return new serviceResponse<null>(false, 400, "Invalid material ID format", null);
            }

            // Validate material type if provided
            if (updateData.type) {
                const validTypes = ['video', 'document', 'quiz', 'assignment', 'reading', 'exercise', 'other'];
                if (!validTypes.includes(updateData.type)) {
                    logger.error(`Invalid material type: ${updateData.type}`);
                    return new serviceResponse<null>(false, 400, "Invalid material type", null);
                }
            }

            // Get the material before update to compare user_display_dates
            const oldMaterial = await CurriculumMaterial.findById(id);
            const oldUserDisplayDates = oldMaterial?.user_display_dates || [];

            const material = await CurriculumMaterial.findByIdAndUpdate(
                id,
                updateData,
                { new: true, runValidators: true }
            ).populate('section_id', 'name curriculum_id');

            if (!material) {
                logger.error(`Curriculum material not found with ID: ${id}`);
                return new serviceResponse<null>(false, 404, "Curriculum material not found", null);
            }

            // Check if user_display_dates was updated and find which user's date changed
            if (updateData.user_display_dates && Array.isArray(updateData.user_display_dates)) {
                const newUserDisplayDates = material.user_display_dates || [];
                
                // Compare old and new to find which user's date changed
                for (const newEntry of newUserDisplayDates) {
                    if (!newEntry.user_id || !newEntry.display_date) continue;
                    
                    const userId = typeof newEntry.user_id === 'string' 
                        ? newEntry.user_id 
                        : newEntry.user_id.toString();
                    
                    const newDate = newEntry.display_date instanceof Date 
                        ? newEntry.display_date 
                        : new Date(newEntry.display_date);
                    
                    // Find the old entry for this user
                    const oldEntry = oldUserDisplayDates.find((entry: any) => 
                        entry.user_id && entry.user_id.toString() === userId
                    );
                    
                    // Check if date changed (or if it's a new entry)
                    const dateChanged = !oldEntry || 
                        (oldEntry.display_date && 
                         new Date(oldEntry.display_date).getTime() !== newDate.getTime());
                    
                    if (dateChanged) {
                        // Adjust subsequent materials for this user (non-blocking)
                        try {
                            const { adjustSubsequentMaterials } = await import('@/services/Enrollment/monthlyScheduleAutomation.service');
                            adjustSubsequentMaterials(id, userId, newDate).catch((error) => {
                                logger.error(`Failed to adjust subsequent materials for material ${id}, user ${userId}: ${error.message}`);
                            });
                        } catch (error: any) {
                            logger.error(`Error importing monthly schedule adjustment service: ${error.message}`);
                        }
                    }
                }
            }

            logger.info(`Curriculum material updated successfully with ID: ${id}`);
            return new serviceResponse<any>(true, 200, "Curriculum material updated successfully", material);
        } catch (error: any) {
            logger.error(`Error updating curriculum material: ${error.message}`);
            return new serviceResponse<null>(false, 500, "Internal server error", null);
        }
    }

    deleteMaterial = async (id: string) => {
        try {
            if (!Types.ObjectId.isValid(id)) {
                logger.error("Invalid material ID format");
                return new serviceResponse<null>(false, 400, "Invalid material ID format", null);
            }

            const material = await CurriculumMaterial.findById(id);
            if (!material) {
                logger.error(`Curriculum material not found with ID: ${id}`);
                return new serviceResponse<null>(false, 404, "Curriculum material not found", null);
            }

            // Delete the material
            await CurriculumMaterial.findByIdAndDelete(id);

            // Update section materials array
            await CurriculumSection.findByIdAndUpdate(
                material.section_id,
                { $pull: { materials: new Types.ObjectId(id) } }
            );

            logger.info(`Curriculum material deleted successfully with ID: ${id}`);
            return new serviceResponse<null>(true, 200, "Curriculum material deleted successfully", null);
        } catch (error: any) {
            logger.error(`Error deleting curriculum material: ${error.message}`);
            return new serviceResponse<null>(false, 500, "Internal server error", null);
        }
    }

    reorderMaterials = async (section_id: string, materialOrders: Array<{ id: string, order: number }>) => {
        try {
            if (!Types.ObjectId.isValid(section_id)) {
                logger.error("Invalid section ID format");
                return new serviceResponse<null>(false, 400, "Invalid section ID format", null);
            }

            // Update each material's order
            const updatePromises = materialOrders.map(({ id, order }) => {
                if (!Types.ObjectId.isValid(id)) {
                    throw new Error(`Invalid material ID format: ${id}`);
                }
                return CurriculumMaterial.findByIdAndUpdate(
                    id,
                    { material_order: order },
                    { new: true }
                );
            });

            await Promise.all(updatePromises);

            // Get updated materials
            const materials = await CurriculumMaterial.find({ section_id: new Types.ObjectId(section_id) })
                .sort({ material_order: 1 });

            logger.info(`Curriculum materials reordered successfully for section: ${section_id}`);
            return new serviceResponse<any>(true, 200, "Curriculum materials reordered successfully", materials);
        } catch (error: any) {
            logger.error(`Error reordering curriculum materials: ${error.message}`);
            return new serviceResponse<null>(false, 500, "Internal server error", null);
        }
    }
}

export default CurriculumMaterialRepository;
