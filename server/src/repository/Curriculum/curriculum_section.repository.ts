import { ICurriculumSectionRepository } from "@/Types/repository.Types";
import logger from "@/utils/logger";
import serviceResponse from "@/utils/serviceResponse";
import CurriculumSection from "@/models/Curriculum/curriculum_sections.model";
import Curriculum from "@/models/Curriculum/curriculum.model";
import { Types } from "mongoose";
import User from "@/models/Profile/profile.model";

class CurriculumSectionRepository implements ICurriculumSectionRepository {

    createSection = async (userId: string,curriculum_id: string, name: string, description?: string, is_prerequisite: boolean = false, section_order: number = 0, display: string = 'all') => {
        try {

            const getUser = await User.findById(userId).select("role");
            if(!getUser){
                logger.error("User not found");
                return new serviceResponse<null>(false, 404, "User not found", null);
            }
            if(getUser.role !== "admin"){
                logger.error("User is not an admin");
                return new serviceResponse<null>(false, 403, "User is not an admin", null);
            }

            if (!Types.ObjectId.isValid(curriculum_id)) {
                logger.error("Invalid curriculum ID format");
                return new serviceResponse<null>(false, 400, "Invalid curriculum ID format", null);
            }

            // Check if curriculum exists
            const curriculum = await Curriculum.findById(curriculum_id);
            if (!curriculum) {
                logger.error(`Curriculum not found with ID: ${curriculum_id}`);
                return new serviceResponse<null>(false, 404, "Curriculum not found", null);
            }

            // If no section_order provided, get the next order
            if (section_order === 0) {
                const lastSection = await CurriculumSection.findOne({ curriculum_id: new Types.ObjectId(curriculum_id) })
                    .sort({ section_order: -1 });
                section_order = lastSection ? lastSection.section_order + 1 : 1;
            }

            const section = await CurriculumSection.create({
                curriculum_id: new Types.ObjectId(curriculum_id),
                name,
                description,
                is_prerequisite,
                section_order,
                materials: [],
                display
            });

            if (!section) {
                logger.error("Curriculum section could not be created");
                return new serviceResponse<null>(false, 400, "Curriculum section could not be created", null);
            }

            // Update curriculum sections array and count
            await Curriculum.findByIdAndUpdate(
                curriculum_id,
                {
                    $push: { sections: section._id },
                    $inc: { sections_count: 1 }
                }
            );

            logger.info(`Curriculum section created successfully with ID: ${section._id}`);
            return new serviceResponse<any>(true, 201, "Curriculum section created successfully", section);
        } catch (error: any) {
            logger.error(`Error creating curriculum section: ${error.message}`);
            return new serviceResponse<null>(false, 500, "Internal server error", null);
        }
    }

    getSectionById = async (id: string) => {
        try {
            if (!Types.ObjectId.isValid(id)) {
                logger.error("Invalid section ID format");
                return new serviceResponse<null>(false, 400, "Invalid section ID format", null);
            }

            const section = await CurriculumSection.findById(id)
                .populate('curriculum_id', 'name course_id')
                .populate('materials');

            if (!section) {
                logger.error(`Curriculum section not found with ID: ${id}`);
                return new serviceResponse<null>(false, 404, "Curriculum section not found", null);
            }

            return new serviceResponse<any>(true, 200, "Curriculum section retrieved successfully", section);
        } catch (error: any) {
            logger.error(`Error retrieving curriculum section: ${error.message}`);
            return new serviceResponse<null>(false, 500, "Internal server error", null);
        }
    }

    getSectionsByCurriculumId = async (curriculum_id: string) => {
        try {
            if (!Types.ObjectId.isValid(curriculum_id)) {
                logger.error("Invalid curriculum ID format");
                return new serviceResponse<null>(false, 400, "Invalid curriculum ID format", null);
            }

            const sections = await CurriculumSection.find({ curriculum_id: new Types.ObjectId(curriculum_id) })
                .populate('materials')
                .sort({ section_order: 1 });

            return new serviceResponse<any>(true, 200, "Curriculum sections retrieved successfully", sections);
        } catch (error: any) {
            logger.error(`Error retrieving curriculum sections: ${error.message}`);
            return new serviceResponse<null>(false, 500, "Internal server error", null);
        }
    }

    updateSection = async (id: string, userId: string, updateData: any) => {
        try {

            const getUser = await User.findById(userId).select("role");
            if(!getUser){
                logger.error("User not found");
                return new serviceResponse<null>(false, 404, "User not found", null);
            }
            if(getUser.role !== "admin" && getUser.role !== "trainer"){
                logger.error("User is not an admin or trainer");
                return new serviceResponse<null>(false, 403, "User is not authorized to update sections", null);
            }

            if (!Types.ObjectId.isValid(id)) {
                logger.error("Invalid section ID format");
                return new serviceResponse<null>(false, 400, "Invalid section ID format", null);
            }

            const section = await CurriculumSection.findByIdAndUpdate(
                id,
                updateData,
                { new: true, runValidators: true }
            ).populate('curriculum_id', 'name course_id')
             .populate('materials');

            if (!section) {
                logger.error(`Curriculum section not found with ID: ${id}`);
                return new serviceResponse<null>(false, 404, "Curriculum section not found", null);
            }

            logger.info(`Curriculum section updated successfully with ID: ${id}`);
            return new serviceResponse<any>(true, 200, "Curriculum section updated successfully", section);
        } catch (error: any) {
            logger.error(`Error updating curriculum section: ${error.message}`);
            return new serviceResponse<null>(false, 500, "Internal server error", null);
        }
    }

    deleteSection = async (id: string) => {
        try {
            if (!Types.ObjectId.isValid(id)) {
                logger.error("Invalid section ID format");
                return new serviceResponse<null>(false, 400, "Invalid section ID format", null);
            }

            const section = await CurriculumSection.findById(id);
            if (!section) {
                logger.error(`Curriculum section not found with ID: ${id}`);
                return new serviceResponse<null>(false, 404, "Curriculum section not found", null);
            }

            // Delete the section
            await CurriculumSection.findByIdAndDelete(id);

            // Update curriculum sections array and count
            await Curriculum.findByIdAndUpdate(
                section.curriculum_id,
                {
                    $pull: { sections: new Types.ObjectId(id) },
                    $inc: { sections_count: -1 }
                }
            );

            logger.info(`Curriculum section deleted successfully with ID: ${id}`);
            return new serviceResponse<null>(true, 200, "Curriculum section deleted successfully", null);
        } catch (error: any) {
            logger.error(`Error deleting curriculum section: ${error.message}`);
            return new serviceResponse<null>(false, 500, "Internal server error", null);
        }
    }

    reorderSections = async (curriculum_id: string, sectionOrders: Array<{ id: string, order: number }>) => {
        try {
            if (!Types.ObjectId.isValid(curriculum_id)) {
                logger.error("Invalid curriculum ID format");
                return new serviceResponse<null>(false, 400, "Invalid curriculum ID format", null);
            }

            // Update each section's order
            const updatePromises = sectionOrders.map(({ id, order }) => {
                if (!Types.ObjectId.isValid(id)) {
                    throw new Error(`Invalid section ID format: ${id}`);
                }
                return CurriculumSection.findByIdAndUpdate(
                    id,
                    { section_order: order },
                    { new: true }
                );
            });

            await Promise.all(updatePromises);

            // Get updated sections
            const sections = await CurriculumSection.find({ curriculum_id: new Types.ObjectId(curriculum_id) })
                .populate('materials')
                .sort({ section_order: 1 });

            logger.info(`Curriculum sections reordered successfully for curriculum: ${curriculum_id}`);
            return new serviceResponse<any>(true, 200, "Curriculum sections reordered successfully", sections);
        } catch (error: any) {
            logger.error(`Error reordering curriculum sections: ${error.message}`);
            return new serviceResponse<null>(false, 500, "Internal server error", null);
        }
    }
}

export default CurriculumSectionRepository;
