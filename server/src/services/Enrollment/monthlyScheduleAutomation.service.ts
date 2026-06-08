import logger from "@/utils/logger";
import Curriculum from "@/models/Curriculum/curriculum.model";
import CurriculumSection from "@/models/Curriculum/curriculum_sections.model";
import CurriculumMaterial from "@/models/Curriculum/curriculum_materials.model";
import { Types } from "mongoose";
import { addMonthsIST } from "@/utils/istDateUtils";

/**
 * Service to schedule materials for monthly_schedule automation type
 * When a user enrolls, this schedules materials to be displayed monthly
 * @param courseId - The course ID the user enrolled in
 * @param userId - The user ID (student ID) who enrolled
 * @param enrollmentDate - The date of enrollment (defaults to current date)
 */
export const scheduleMonthlyMaterials = async (
    courseId: string,
    userId: string,
    enrollmentDate: Date = new Date()
): Promise<void> => {
    try {
        logger.info(`[Monthly Schedule] Starting material scheduling for course ${courseId}, user ${userId}, enrollment date: ${enrollmentDate}`);

        // Validate inputs
        if (!Types.ObjectId.isValid(courseId)) {
            logger.error(`[Monthly Schedule] Invalid course ID: ${courseId}`);
            return;
        }

        if (!Types.ObjectId.isValid(userId)) {
            logger.error(`[Monthly Schedule] Invalid user ID: ${userId}`);
            return;
        }

        // Find all curriculums for this course
        const curriculums = await Curriculum.find({ course_id: new Types.ObjectId(courseId) });
        
        if (!curriculums || curriculums.length === 0) {
            logger.info(`[Monthly Schedule] No curriculums found for course ${courseId}`);
            return;
        }

        logger.info(`[Monthly Schedule] Found ${curriculums.length} curriculum(s) for course ${courseId}`);

        // Process each curriculum
        for (const curriculum of curriculums) {
            // Find all sections with monthly_schedule automation type
            const sections = await CurriculumSection.find({
                curriculum_id: curriculum._id,
                automation: true,
                automation_type: 'monthly_schedule'
            }).populate('materials');

            if (!sections || sections.length === 0) {
                logger.info(`[Monthly Schedule] No monthly_schedule sections found in curriculum ${curriculum._id}`);
                continue;
            }

            logger.info(`[Monthly Schedule] Found ${sections.length} section(s) with monthly_schedule in curriculum ${curriculum._id}`);

            // Process each section
            for (const section of sections) {
                if (!section.materials || section.materials.length === 0) {
                    logger.info(`[Monthly Schedule] Section ${section._id} has no materials`);
                    continue;
                }

                // Get materials sorted by material_order
                const materialIds = section.materials.map((m: any) => 
                    typeof m === 'object' && m._id ? m._id : m
                );

                const materials = await CurriculumMaterial.find({
                    _id: { $in: materialIds }
                }).sort({ material_order: 1 });

                if (!materials || materials.length === 0) {
                    logger.info(`[Monthly Schedule] No materials found for section ${section._id}`);
                    continue;
                }

                logger.info(`[Monthly Schedule] Processing ${materials.length} material(s) for section ${section._id}`);

                // Build all updates first, then write them in a single bulkWrite so a
                // mid-loop failure can't leave the section with partially assigned dates
                const bulkOps: any[] = [];

                for (let i = 0; i < materials.length; i++) {
                    const material = materials[i];

                    // Calculate display date (IST calendar, at IST midnight)
                    // First material: enrollment date (immediate)
                    // Subsequent materials: enrollment date + i months
                    // Day of month is preserved (e.g., Nov 5 -> Dec 5 -> Jan 5) and
                    // clamped to the target month's length (Jan 31 -> Feb 28/29)
                    const displayDate = addMonthsIST(enrollmentDate, i);

                    // Initialize user_display_dates if it doesn't exist
                    const userDisplayDates = material.user_display_dates || [];

                    // Check if user already has a display date entry
                    const existingIndex = userDisplayDates.findIndex(
                        (entry: any) => entry.user_id && entry.user_id.toString() === userId.toString()
                    );

                    const userDisplayEntry = {
                        user_id: new Types.ObjectId(userId),
                        display_date: displayDate
                    } as any;

                    if (existingIndex >= 0) {
                        // Update existing entry
                        userDisplayDates[existingIndex] = userDisplayEntry;
                        logger.info(`[Monthly Schedule] Updating display date for material ${material._id}, user ${userId}, date: ${displayDate.toISOString()}`);
                    } else {
                        // Add new entry
                        userDisplayDates.push(userDisplayEntry);
                        logger.info(`[Monthly Schedule] Adding display date for material ${material._id}, user ${userId}, date: ${displayDate.toISOString()}`);
                    }

                    bulkOps.push({
                        updateOne: {
                            filter: { _id: material._id },
                            update: {
                                $set: {
                                    user_display_dates: userDisplayDates,
                                    automate: true
                                }
                            }
                        }
                    });
                }

                if (bulkOps.length > 0) {
                    await CurriculumMaterial.bulkWrite(bulkOps, { ordered: true });
                }

                logger.info(`[Monthly Schedule] Completed scheduling for section ${section._id}`);
            }
        }

        logger.info(`[Monthly Schedule] Completed material scheduling for course ${courseId}, user ${userId}`);
    } catch (error: any) {
        logger.error(`[Monthly Schedule] Error scheduling materials: ${error.message}`);
        logger.error(`[Monthly Schedule] Error stack: ${error.stack}`);
        // Don't throw - we don't want to break enrollment if scheduling fails
    }
};

/**
 * Adjust subsequent materials when a display date is changed for a monthly_schedule section
 * @param materialId - The material ID whose display date was changed
 * @param userId - The user ID whose display date was changed
 * @param newDisplayDate - The new display date that was set
 */
export const adjustSubsequentMaterials = async (
    materialId: string,
    userId: string,
    newDisplayDate: Date
): Promise<void> => {
    try {
        logger.info(`[Monthly Schedule Adjust] Starting adjustment for material ${materialId}, user ${userId}, new date: ${newDisplayDate}`);

        // Validate inputs
        if (!Types.ObjectId.isValid(materialId)) {
            logger.error(`[Monthly Schedule Adjust] Invalid material ID: ${materialId}`);
            return;
        }

        if (!Types.ObjectId.isValid(userId)) {
            logger.error(`[Monthly Schedule Adjust] Invalid user ID: ${userId}`);
            return;
        }

        // Get the material to find its section
        const material = await CurriculumMaterial.findById(materialId);
        if (!material) {
            logger.error(`[Monthly Schedule Adjust] Material not found: ${materialId}`);
            return;
        }

        // Get the section to check if it has monthly_schedule automation
        const section = await CurriculumSection.findById(material.section_id);
        if (!section) {
            logger.error(`[Monthly Schedule Adjust] Section not found for material ${materialId}`);
            return;
        }

        // Only proceed if section has monthly_schedule automation type
        if (!section.automation || section.automation_type !== 'monthly_schedule') {
            logger.info(`[Monthly Schedule Adjust] Section ${section._id} does not have monthly_schedule automation, skipping adjustment`);
            return;
        }

        logger.info(`[Monthly Schedule Adjust] Section ${section._id} has monthly_schedule automation, proceeding with adjustment`);

        // Get all materials in this section sorted by material_order
        const sectionMaterialIds = section.materials.map((m: any) => 
            typeof m === 'object' && m._id ? m._id : m
        );

        const allMaterials = await CurriculumMaterial.find({
            _id: { $in: sectionMaterialIds }
        }).sort({ material_order: 1 });

        if (!allMaterials || allMaterials.length === 0) {
            logger.info(`[Monthly Schedule Adjust] No materials found in section ${section._id}`);
            return;
        }

        // Find the index of the updated material
        const updatedMaterialIndex = allMaterials.findIndex(
            (m) => m._id.toString() === materialId.toString()
        );

        if (updatedMaterialIndex === -1) {
            logger.error(`[Monthly Schedule Adjust] Updated material ${materialId} not found in section materials`);
            return;
        }

        logger.info(`[Monthly Schedule Adjust] Found updated material at index ${updatedMaterialIndex} of ${allMaterials.length} materials`);

        // Adjust all subsequent materials (those after the updated one)
        const subsequentMaterials = allMaterials.slice(updatedMaterialIndex + 1);
        
        if (subsequentMaterials.length === 0) {
            logger.info(`[Monthly Schedule Adjust] No subsequent materials to adjust`);
            return;
        }

        logger.info(`[Monthly Schedule Adjust] Adjusting ${subsequentMaterials.length} subsequent material(s)`);

        // Build all updates first, then write them in a single bulkWrite so a
        // mid-loop failure can't leave the cascade partially applied
        const bulkOps: any[] = [];

        for (let i = 0; i < subsequentMaterials.length; i++) {
            const subsequentMaterial = subsequentMaterials[i];

            // Calculate new display date: base date + (i + 1) months
            // (IST calendar, at IST midnight, day clamped to target month's length)
            const adjustedDate = addMonthsIST(newDisplayDate, i + 1);

            // Get or initialize user_display_dates
            const userDisplayDates = subsequentMaterial.user_display_dates || [];

            // Find existing entry for this user
            const existingIndex = userDisplayDates.findIndex(
                (entry: any) => entry.user_id && entry.user_id.toString() === userId.toString()
            );

            const userDisplayEntry = {
                user_id: new Types.ObjectId(userId),
                display_date: adjustedDate
            } as any;

            if (existingIndex >= 0) {
                // Update existing entry
                userDisplayDates[existingIndex] = userDisplayEntry;
                logger.info(`[Monthly Schedule Adjust] Updating display date for material ${subsequentMaterial._id}, user ${userId}, date: ${adjustedDate.toISOString()}`);
            } else {
                // Add new entry
                userDisplayDates.push(userDisplayEntry);
                logger.info(`[Monthly Schedule Adjust] Adding display date for material ${subsequentMaterial._id}, user ${userId}, date: ${adjustedDate.toISOString()}`);
            }

            bulkOps.push({
                updateOne: {
                    filter: { _id: subsequentMaterial._id },
                    update: {
                        $set: {
                            user_display_dates: userDisplayDates,
                            automate: true
                        }
                    }
                }
            });
        }

        if (bulkOps.length > 0) {
            await CurriculumMaterial.bulkWrite(bulkOps, { ordered: true });
        }

        logger.info(`[Monthly Schedule Adjust] Completed adjustment for material ${materialId}, user ${userId}`);
    } catch (error: any) {
        logger.error(`[Monthly Schedule Adjust] Error adjusting materials: ${error.message}`);
        logger.error(`[Monthly Schedule Adjust] Error stack: ${error.stack}`);
        // Don't throw - we don't want to break material update if adjustment fails
    }
};

