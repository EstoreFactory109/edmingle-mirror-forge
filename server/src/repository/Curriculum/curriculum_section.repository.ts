import { ICurriculumSectionRepository } from "@/Types/repository.Types";
import logger from "@/utils/logger";
import serviceResponse from "@/utils/serviceResponse";
import CurriculumSection from "@/models/Curriculum/curriculum_sections.model";
import Curriculum from "@/models/Curriculum/curriculum.model";
import { Types } from "mongoose";
import User from "@/models/Profile/profile.model";
import { isAutomationActive, isStartOfNewPeriod, hasStartDayWindowExpired } from "@/utils/automationUtils";
import UserMaterialSelectionHistory from "@/models/Curriculum/user_material_selection_history.model";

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
                .populate('materials')
                .populate('materialSelected.userId', 'name email')
                .populate('materialSelected.materialId', 'title type');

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
                .populate('materialSelected.userId', 'name email')
                .populate('materialSelected.materialId', 'title type')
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
             .populate('materials')
             .populate({
                path: 'materialSelected.userId',
                model: 'Profile',
                select: 'first_name last_name email'
             })
             .populate({
                path: 'materialSelected.materialId',
                select: 'title type'
             });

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

    disableSectionAutomation = async (id: string, userId: string) => {
        try {
            const getUser = await User.findById(userId).select("role");
            if (!getUser) {
                logger.error("User not found");
                return new serviceResponse<null>(false, 404, "User not found", null);
            }
            if (getUser.role !== "admin" && getUser.role !== "trainer") {
                logger.error("User is not authorized to disable automation");
                return new serviceResponse<null>(false, 403, "User is not authorized to disable automation", null);
            }

            if (!Types.ObjectId.isValid(id)) {
                logger.error("Invalid section ID format");
                return new serviceResponse<null>(false, 400, "Invalid section ID format", null);
            }

            const section = await CurriculumSection.findByIdAndUpdate(
                id,
                {
                    $set: { automation: false },
                    $unset: {
                        automation_period: "",
                        automation_days: "",
                        automation_months: "",
                        automation_start_day: "",
                        automation_end_day: "",
                        automation_start_date: "",
                        automation_end_date: "",
                        automation_type: "",
                        materialSelected: ""
                    }
                },
                { new: true, runValidators: false }
            )
                .populate('curriculum_id', 'name course_id')
                .populate('materials')
                .populate({
                    path: 'materialSelected.userId',
                    model: 'Profile',
                    select: 'first_name last_name email'
                })
                .populate({
                    path: 'materialSelected.materialId',
                    select: 'title type'
                });

            if (!section) {
                logger.error(`Curriculum section not found with ID: ${id}`);
                return new serviceResponse<null>(false, 404, "Curriculum section not found", null);
            }

            try {
                const CurriculumMaterial = (await import('@/models/Curriculum/curriculum_materials.model')).default;
                const updateResult = await CurriculumMaterial.updateMany(
                    { section_id: new Types.ObjectId(id) },
                    {
                        $set: { automate: false, user_display_dates: [] },
                        $unset: { schedule_date: "" }
                    }
                );
                logger.info(`Disabled automation on section ${id}; reset ${updateResult.modifiedCount} material(s)`);
            } catch (materialError: any) {
                logger.error(`Error resetting materials after disabling automation: ${materialError.message}`);
            }

            logger.info(`Section automation disabled for ID: ${id}`);
            return new serviceResponse<any>(true, 200, "Section automation removed successfully", section);
        } catch (error: any) {
            logger.error(`Error disabling section automation: ${error.message}`);
            return new serviceResponse<null>(false, 500, "Internal server error", null);
        }
    }

    updateSectionAutomation = async (id: string, userId: string, automationData: any) => {
        try {
            // Log the received automation data for debugging
            logger.info(`[DEBUG] Received automation data: ${JSON.stringify(automationData)}`);
            logger.info(`[DEBUG] automation_type value: ${automationData.automation_type}`);
            logger.info(`[DEBUG] automation_type type: ${typeof automationData.automation_type}`);

            const getUser = await User.findById(userId).select("role");
            if(!getUser){
                logger.error("User not found");
                return new serviceResponse<null>(false, 404, "User not found", null);
            }

            if (!Types.ObjectId.isValid(id)) {
                logger.error("Invalid section ID format");
                return new serviceResponse<null>(false, 400, "Invalid section ID format", null);
            }

            if (automationData.automation === false) {
                // A webinar section gets its own teardown: the shared reset below
                // clears automate/schedule_date/user_display_dates, which belong to
                // the video automation and must not run for a webinar section.
                const current = await CurriculumSection.findById(id).select("automation_type").lean();
                if ((current as any)?.automation_type === 'webinar_schedules_for_students') {
                    logger.info("Webinar schedules section detected, using dedicated disable method");
                    return await this.disableWebinarSchedulesAutomation(id, userId);
                }
                return await this.disableSectionAutomation(id, userId);
            }

            // Check if automation_type is 'video_schedules_for_trainers'
            // If so, call the dedicated method instead
            if (automationData.automation_type === 'video_schedules_for_trainers') {
                logger.info("Video schedules for trainers automation type detected, using dedicated method");
                return await this.enableVideoSchedulesAutomation(id, userId);
            }

            // Check if automation_type is 'webinar_schedules_for_students'
            // If so, call the dedicated method instead
            if (automationData.automation_type === 'webinar_schedules_for_students') {
                logger.info("Webinar schedules for students automation type detected, using dedicated method");
                return await this.enableWebinarSchedulesAutomation(id, userId);
            }

            // Log if monthly_schedule automation type is being set
            if (automationData.automation_type === 'monthly_schedule') {
                logger.info("Monthly schedule automation type detected, proceeding with normal update flow");
            }

            // Define allowed automation fields
            const allowedFields = [
                'automation',
                'automation_period',
                'automation_days',
                'automation_months',
                'automation_start_day',
                'automation_end_day',
                'automation_start_date',
                'automation_end_date',
                'automation_type',
                'materialSelected'
            ];

            // Check if user is trying to update only materialSelected (allowed for students)
            const isOnlyMaterialSelected = Object.keys(automationData).length === 1 && 
                                         automationData.hasOwnProperty('materialSelected');

            // If updating fields other than materialSelected, require admin/trainer role
            if (!isOnlyMaterialSelected && getUser.role !== "admin" && getUser.role !== "trainer"){
                logger.error("User is not an admin or trainer");
                return new serviceResponse<null>(false, 403, "User is not authorized to update automation settings", null);
            }

            // Filter only allowed automation fields
            const filteredData: any = {};
            for (const field of allowedFields) {
                if (automationData.hasOwnProperty(field)) {
                    filteredData[field] = automationData[field];
                }
            }

            if (Object.keys(filteredData).length === 0) {
                logger.error("No valid automation fields to update");
                return new serviceResponse<null>(false, 400, "No valid automation fields to update", null);
            }

            // If student is updating, only allow materialSelected
            if (getUser.role === "student" && !isOnlyMaterialSelected) {
                logger.error("Students can only update materialSelected field");
                return new serviceResponse<null>(false, 403, "Students can only update materialSelected field", null);
            }

            // Convert date strings to Date objects if needed
            if (filteredData.automation_start_date && typeof filteredData.automation_start_date === 'string') {
                filteredData.automation_start_date = new Date(filteredData.automation_start_date);
            }
            if (filteredData.automation_end_date && typeof filteredData.automation_end_date === 'string') {
                filteredData.automation_end_date = new Date(filteredData.automation_end_date);
            }
            if (filteredData.automation_months && Array.isArray(filteredData.automation_months)) {
                filteredData.automation_months = filteredData.automation_months.map((date: any) => 
                    typeof date === 'string' ? new Date(date) : date
                );
            }

            // Handle materialSelected separately - use user-specific selection
            let updateOperation: any = {};
            const materialSelected = filteredData.materialSelected;
            
            if (materialSelected !== undefined && userId) {
                delete filteredData.materialSelected; // Remove from $set operation
                
                // Check if the section has the correct automation type for material selection
                const section = await CurriculumSection.findById(id).select('automation_type');
                if (!section) {
                    logger.error(`Section not found with ID: ${id}`);
                    return new serviceResponse<null>(false, 404, "Section not found", null);
                }
                
                // Only allow material selection if automation_type is 'automatic_suggestions'
                if (section.automation_type !== 'automatic_suggestions') {
                    logger.error(`Material selection is only allowed when automation_type is 'automatic_suggestions'. Current type: ${section.automation_type}`);
                    return new serviceResponse<null>(false, 400, "Material selection is only allowed for sections with automatic suggestions automation", null);
                }
                
                if (Array.isArray(materialSelected) && materialSelected.length > 0) {
                    // Get the first material ID (since we're only allowing one selection per user)
                    const materialId = materialSelected[0];
                    
                    if (typeof materialId === 'string' && Types.ObjectId.isValid(materialId)) {
                        const materialObjectId = new Types.ObjectId(materialId);
                        const userObjectId = new Types.ObjectId(userId);
                        
                        // First, remove any existing selection for this user
                        await CurriculumSection.updateOne(
                            { _id: id },
                            { $pull: { materialSelected: { userId: userObjectId } } }
                        );
                        
                        // Then add the new selection with per-user timestamp
                        updateOperation.$push = {
                            materialSelected: {
                                userId: userObjectId,
                                materialId: materialObjectId,
                                selectedAt: new Date() // Per-user timestamp for period-based cleanup
                            }
                        };

                        // Also add to the user's selection history for tracking previously watched videos
                        try {
                            // Check if this material is already in the history
                            const existingHistory = await UserMaterialSelectionHistory.findOne({
                                userId: userObjectId,
                                sectionId: new Types.ObjectId(id),
                                "selections.materialId": materialObjectId
                            });

                            if (!existingHistory) {
                                // Add to history using upsert
                                await UserMaterialSelectionHistory.findOneAndUpdate(
                                    {
                                        userId: userObjectId,
                                        sectionId: new Types.ObjectId(id)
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
                                        upsert: true
                                    }
                                );
                                logger.info(`Added material ${materialId} to selection history for user ${userId} in section ${id}`);
                            }
                        } catch (historyError: any) {
                            logger.error(`Error adding to selection history: ${historyError.message}`);
                            // Don't fail the main operation if history update fails
                        }
                    }
                } else if (Array.isArray(materialSelected) && materialSelected.length === 0) {
                    // If empty array, clear this user's selection only
                    const userObjectId = new Types.ObjectId(userId);
                    updateOperation.$pull = {
                        materialSelected: { userId: userObjectId }
                    };
                }
            }

            // Add other fields to $set
            if (Object.keys(filteredData).length > 0) {
                if (!updateOperation.$set) {
                    updateOperation.$set = {};
                }
                Object.assign(updateOperation.$set, filteredData);
                
                // Log automation_type if it's being set
                if (filteredData.automation_type) {
                    logger.info(`Setting automation_type to: ${filteredData.automation_type}`);
                }
            }
            
            // If no operations, create empty object to ensure update happens
            if (Object.keys(updateOperation).length === 0) {
                updateOperation = { $set: {} };
            }

            const section = await CurriculumSection.findByIdAndUpdate(
                id,
                updateOperation,
                { new: true, runValidators: false } // Disable validators for atomic operations since we validate at application level
            ).populate('curriculum_id', 'name course_id')
             .populate('materials')
             .populate({
                path: 'materialSelected.userId',
                model: 'Profile',
                select: 'first_name last_name email'
             })
             .populate({
                path: 'materialSelected.materialId',
                select: 'title type'
             });

            if (!section) {
                logger.error(`Curriculum section not found with ID: ${id}`);
                return new serviceResponse<null>(false, 404, "Curriculum section not found", null);
            }

            // If automation_type is set to 'monthly_schedule', set automate: true for all materials in this section
            if (filteredData.automation_type === 'monthly_schedule') {
                try {
                    const CurriculumMaterial = await import('@/models/Curriculum/curriculum_materials.model');
                    
                    // For monthly_schedule, we need to set schedule_date as well (required when automate is true)
                    // Set to a far future date as placeholder since actual scheduling uses user_display_dates
                    const placeholderDate = new Date();
                    placeholderDate.setFullYear(placeholderDate.getFullYear() + 10);
                    
                    // Query materials directly by section_id to ensure we get all materials
                    const updateResult = await CurriculumMaterial.default.updateMany(
                        { section_id: new Types.ObjectId(id) },
                        { 
                            $set: { 
                                automate: true,
                                schedule_date: placeholderDate
                            } 
                        }
                    );
                    
                    logger.info(`[Monthly Schedule] Set automate: true for ${updateResult.modifiedCount} material(s) in section ${id}`);
                } catch (error: any) {
                    logger.error(`[Monthly Schedule] Error setting automate for materials: ${error.message}`);
                    // Don't fail the section update if material update fails
                }
            }

            logger.info(`Curriculum section automation updated successfully with ID: ${id}`);
            return new serviceResponse<any>(true, 200, "Section automation updated successfully", section);
        } catch (error: any) {
            logger.error(`Error updating section automation: ${error.message}`);
            return new serviceResponse<null>(false, 500, "Internal server error", null);
        }
    }

    cleanupMaterialSelectedOutsideRange = async (curriculumId?: string) => {
        try {
            // Build query to find sections with automation enabled and materialSelected
            const query: any = {
                automation: true,
                automation_type: 'automatic_suggestions',
                materialSelected: { $exists: true, $ne: [] } // Has materialSelected that needs cleanup
            };

            // If curriculumId is provided, filter by it
            if (curriculumId && Types.ObjectId.isValid(curriculumId)) {
                query.curriculum_id = new Types.ObjectId(curriculumId);
            }

            // Find all sections with automation enabled
            const sections = await CurriculumSection.find(query);

            if (sections.length === 0) {
                logger.info('No sections found with automation and materialSelected');
                return new serviceResponse<any>(true, 200, "No sections to cleanup", { cleaned: 0 });
            }

            let cleanedCount = 0;
            const cleanedSectionIds: string[] = [];

            for (const section of sections) {
                try {
                    // Debug logging
                    logger.info(`[CLEANUP DEBUG] Section: ${section._id} (${section.name})`);
                    logger.info(`[CLEANUP DEBUG] - automation: ${section.automation}`);
                    logger.info(`[CLEANUP DEBUG] - automation_type: ${section.automation_type}`);
                    logger.info(`[CLEANUP DEBUG] - automation_period: ${section.automation_period}`);
                    logger.info(`[CLEANUP DEBUG] - automation_start_day: ${section.automation_start_day}`);
                    logger.info(`[CLEANUP DEBUG] - automation_end_day: ${section.automation_end_day}`);
                    logger.info(`[CLEANUP DEBUG] - materialSelected count: ${section.materialSelected?.length || 0}`);

                    if (!section.materialSelected || section.materialSelected.length === 0) {
                        logger.info(`[CLEANUP DEBUG] - No materialSelected to check`);
                        continue;
                    }

                    // ── DAYS PERIOD ───────────────────────────────────────────────
                    // Each selection is kept for its full 96-hour start-day window so it
                    // stays the user's current selection the whole time. We do NOT blanket
                    // clear when the window is momentarily closed (that previously destroyed
                    // selections and broke when the start day was reconfigured). A selection
                    // is removed only once its own window has elapsed.
                    if (section.automation_period === 'days') {
                        const userIdsToRemove: string[] = [];

                        for (const selection of section.materialSelected) {
                            const userSelectedAt = selection.selectedAt;

                            // If no selectedAt, it's old data - remove it
                            if (!userSelectedAt) {
                                logger.info(`[CLEANUP DEBUG] - User ${selection.userId}: No selectedAt, marking for removal (old data)`);
                                userIdsToRemove.push(selection.userId.toString());
                                continue;
                            }

                            // Remove only after this user's 96h start-day window has ended
                            const expired = hasStartDayWindowExpired(
                                section.automation_start_day,
                                userSelectedAt
                            );

                            if (expired) {
                                logger.info(`[CLEANUP DEBUG] - User ${selection.userId}: selectedAt=${userSelectedAt}, 96h window ended - marking for removal`);
                                userIdsToRemove.push(selection.userId.toString());
                            } else {
                                logger.info(`[CLEANUP DEBUG] - User ${selection.userId}: selectedAt=${userSelectedAt}, still within 96h window - keeping`);
                            }
                        }

                        if (userIdsToRemove.length > 0) {
                            await CurriculumSection.findByIdAndUpdate(
                                section._id,
                                { $pull: { materialSelected: { userId: { $in: userIdsToRemove } } } },
                                { new: true }
                            );
                            cleanedCount++;
                            cleanedSectionIds.push(section._id.toString());
                            logger.info(`Cleaned up ${userIdsToRemove.length} expired user selections for section: ${section._id} (${section.name}) - 96h window ended`);
                        } else {
                            logger.info(`[CLEANUP DEBUG] - No expired user selections to remove for section: ${section._id}`);
                        }
                        continue;
                    }

                    // ── MONTHS PERIOD (unchanged) ─────────────────────────────────
                    // Check if automation is currently active
                    const isActive = isAutomationActive(
                        section.automation,
                        section.automation_type,
                        section.automation_period,
                        section.automation_start_day,
                        section.automation_end_day,
                        section.automation_start_date,
                        section.automation_end_date
                    );
                    logger.info(`[CLEANUP DEBUG] - isActive: ${isActive}`);

                    // If automation is NOT active, clear ALL selections
                    if (!isActive) {
                        await CurriculumSection.findByIdAndUpdate(
                            section._id,
                            { $set: { materialSelected: [] } },
                            { new: true }
                        );
                        cleanedCount++;
                        cleanedSectionIds.push(section._id.toString());
                        logger.info(`Cleaned up ALL materialSelected for section: ${section._id} (${section.name}) - outside automation range`);
                        continue;
                    }

                    // PER-USER CLEANUP: Check each user's selectedAt individually
                    const userIdsToRemove: string[] = [];

                    for (const selection of section.materialSelected) {
                        const userSelectedAt = selection.selectedAt;

                        // If no selectedAt, it's old data - remove it
                        if (!userSelectedAt) {
                            logger.info(`[CLEANUP DEBUG] - User ${selection.userId}: No selectedAt, marking for removal (old data)`);
                            userIdsToRemove.push(selection.userId.toString());
                            continue;
                        }

                        // Check if this user's selection is from a previous period
                        const isUserSelectionOld = isStartOfNewPeriod(
                            section.automation_period,
                            section.automation_start_day,
                            section.automation_start_date,
                            userSelectedAt
                        );

                        if (isUserSelectionOld) {
                            logger.info(`[CLEANUP DEBUG] - User ${selection.userId}: selectedAt=${userSelectedAt}, from previous period - marking for removal`);
                            userIdsToRemove.push(selection.userId.toString());
                        } else {
                            logger.info(`[CLEANUP DEBUG] - User ${selection.userId}: selectedAt=${userSelectedAt}, current period - keeping`);
                        }
                    }

                    // Remove old selections
                    if (userIdsToRemove.length > 0) {
                        await CurriculumSection.findByIdAndUpdate(
                            section._id,
                            { $pull: { materialSelected: { userId: { $in: userIdsToRemove } } } },
                            { new: true }
                        );
                        cleanedCount++;
                        cleanedSectionIds.push(section._id.toString());
                        logger.info(`Cleaned up ${userIdsToRemove.length} user selections for section: ${section._id} (${section.name}) - previous period`);
                    } else {
                        logger.info(`[CLEANUP DEBUG] - No user selections to remove for section: ${section._id}`);
                    }
                } catch (error: any) {
                    logger.error(`Error cleaning up section ${section._id}: ${error.message}`);
                }
            }

            logger.info(`Material automation cleanup completed. Cleaned ${cleanedCount} sections.`);
            return new serviceResponse<any>(true, 200, "Material cleanup completed", { 
                cleaned: cleanedCount,
                sectionIds: cleanedSectionIds
            });
        } catch (error: any) {
            logger.error(`Error in cleanupMaterialSelectedOutsideRange: ${error.message}`);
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
                .populate('materialSelected.userId', 'name email')
                .populate('materialSelected.materialId', 'title type')
                .sort({ section_order: 1 });

            logger.info(`Curriculum sections reordered successfully for curriculum: ${curriculum_id}`);
            return new serviceResponse<any>(true, 200, "Curriculum sections reordered successfully", sections);
        } catch (error: any) {
            logger.error(`Error reordering curriculum sections: ${error.message}`);
            return new serviceResponse<null>(false, 500, "Internal server error", null);
        }
    }

    enableVideoSchedulesAutomation = async (sectionId: string, userId: string) => {
        try {
            const getUser = await User.findById(userId).select("role");
            if(!getUser){
                logger.error("User not found");
                return new serviceResponse<null>(false, 404, "User not found", null);
            }
            if(getUser.role !== "admin" && getUser.role !== "trainer"){
                logger.error("User is not an admin or trainer");
                return new serviceResponse<null>(false, 403, "User is not authorized to enable automation", null);
            }

            if (!Types.ObjectId.isValid(sectionId)) {
                logger.error("Invalid section ID format");
                return new serviceResponse<null>(false, 400, "Invalid section ID format", null);
            }

            // Find the section
            const section = await CurriculumSection.findById(sectionId)
                .populate('materials')
                .populate('materialSelected.userId', 'name email')
                .populate('materialSelected.materialId', 'title type');
            if (!section) {
                logger.error(`Curriculum section not found with ID: ${sectionId}`);
                return new serviceResponse<null>(false, 404, "Curriculum section not found", null);
            }

            // Update section with automation enabled and type set to video_schedules_for_trainers
            section.automation = true;
            section.automation_type = 'video_schedules_for_trainers';
            await section.save();

            // Import CurriculumMaterial model
            const CurriculumMaterial = (await import('@/models/Curriculum/curriculum_materials.model')).default;

            // Update all materials in this section to have automate = true
            const materialIds = section.materials;
            if (materialIds && materialIds.length > 0) {
                await CurriculumMaterial.updateMany(
                    { _id: { $in: materialIds } },
                    { $set: { automate: true } }
                );
                logger.info(`Updated ${materialIds.length} materials to automate = true for section ${sectionId}`);
            }

            // Reload section with updated materials
            const updatedSection = await CurriculumSection.findById(sectionId)
                .populate('curriculum_id', 'name course_id')
                .populate('materials')
                .populate('materialSelected.userId', 'name email')
                .populate('materialSelected.materialId', 'title type');

            logger.info(`Video schedules automation enabled for section: ${sectionId}`);
            return new serviceResponse<any>(true, 200, "Video schedules automation enabled successfully", updatedSection);
        } catch (error: any) {
            logger.error(`Error enabling video schedules automation: ${error.message}`);
            return new serviceResponse<null>(false, 500, "Internal server error", null);
        }
    }

    /**
     * Enable webinar_schedules_for_students on a section.
     *
     * Deliberately does NOT touch `automate` on the section's materials — that
     * flag belongs to video_schedules_for_trainers (dashboard visibility). A
     * webinar material is driven purely by webinar_link + webinar_schedule_*,
     * so the two automations share no state.
     *
     * Send state (webinar_sent_date / webinar_sent_student_ids) is cleared so a
     * re-enable always starts clean — otherwise a stale same-day stamp would
     * suppress the first send after re-enabling.
     */
    enableWebinarSchedulesAutomation = async (sectionId: string, userId: string) => {
        try {
            const getUser = await User.findById(userId).select("role");
            if(!getUser){
                logger.error("User not found");
                return new serviceResponse<null>(false, 404, "User not found", null);
            }
            if(getUser.role !== "admin" && getUser.role !== "trainer"){
                logger.error("User is not an admin or trainer");
                return new serviceResponse<null>(false, 403, "User is not authorized to enable automation", null);
            }

            if (!Types.ObjectId.isValid(sectionId)) {
                logger.error("Invalid section ID format");
                return new serviceResponse<null>(false, 400, "Invalid section ID format", null);
            }

            const section = await CurriculumSection.findById(sectionId).populate('materials');
            if (!section) {
                logger.error(`Curriculum section not found with ID: ${sectionId}`);
                return new serviceResponse<null>(false, 404, "Curriculum section not found", null);
            }

            section.automation = true;
            section.automation_type = 'webinar_schedules_for_students';
            await section.save();

            const CurriculumMaterial = (await import('@/models/Curriculum/curriculum_materials.model')).default;

            const materialIds = section.materials;
            if (materialIds && materialIds.length > 0) {
                await CurriculumMaterial.updateMany(
                    { _id: { $in: materialIds } },
                    { $unset: { webinar_sent_date: "", webinar_sent_student_ids: "" } }
                );
                logger.info(`Cleared webinar send state on ${materialIds.length} material(s) for section ${sectionId}`);
            }

            const updatedSection = await CurriculumSection.findById(sectionId)
                .populate('curriculum_id', 'name course_id')
                .populate('materials');

            logger.info(`Webinar schedules automation enabled for section: ${sectionId}`);
            return new serviceResponse<any>(true, 200, "Webinar schedules automation enabled successfully", updatedSection);
        } catch (error: any) {
            logger.error(`Error enabling webinar schedules automation: ${error.message}`);
            return new serviceResponse<null>(false, 500, "Internal server error", null);
        }
    }

    /**
     * Disable automation on a webinar_schedules_for_students section.
     *
     * Separate from the shared disableSectionAutomation so that turning a webinar
     * section off never runs the video path's material reset (which clears
     * automate/schedule_date/user_display_dates). Only send STATE is cleared here;
     * webinar_link / webinar_link_mode / webinar_schedule_* are admin
     * configuration and are preserved so the section can be re-enabled as-is.
     */
    disableWebinarSchedulesAutomation = async (sectionId: string, userId: string) => {
        try {
            const getUser = await User.findById(userId).select("role");
            if(!getUser){
                logger.error("User not found");
                return new serviceResponse<null>(false, 404, "User not found", null);
            }
            if(getUser.role !== "admin" && getUser.role !== "trainer"){
                logger.error("User is not an admin or trainer");
                return new serviceResponse<null>(false, 403, "User is not authorized to disable automation", null);
            }

            if (!Types.ObjectId.isValid(sectionId)) {
                logger.error("Invalid section ID format");
                return new serviceResponse<null>(false, 400, "Invalid section ID format", null);
            }

            const section = await CurriculumSection.findByIdAndUpdate(
                sectionId,
                {
                    $set: { automation: false },
                    $unset: { automation_type: "" }
                },
                { new: true, runValidators: false }
            ).populate('materials');

            if (!section) {
                logger.error(`Curriculum section not found with ID: ${sectionId}`);
                return new serviceResponse<null>(false, 404, "Curriculum section not found", null);
            }

            try {
                const CurriculumMaterial = (await import('@/models/Curriculum/curriculum_materials.model')).default;
                const updateResult = await CurriculumMaterial.updateMany(
                    { section_id: new Types.ObjectId(sectionId) },
                    { $unset: { webinar_sent_date: "", webinar_sent_student_ids: "" } }
                );
                logger.info(`Disabled webinar automation on section ${sectionId}; cleared send state on ${updateResult.modifiedCount} material(s)`);
            } catch (materialError: any) {
                logger.error(`Error clearing webinar send state after disabling automation: ${materialError.message}`);
            }

            logger.info(`Webinar schedules automation disabled for section: ${sectionId}`);
            return new serviceResponse<any>(true, 200, "Webinar schedules automation removed successfully", section);
        } catch (error: any) {
            logger.error(`Error disabling webinar schedules automation: ${error.message}`);
            return new serviceResponse<null>(false, 500, "Internal server error", null);
        }
    }

    /**
     * Get the user's selection history for a section (previously watched videos)
     * @param userId - User ID
     * @param sectionId - Section ID
     */
    getUserSelectionHistory = async (userId: string, sectionId: string) => {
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
            logger.error(`Error retrieving selection history: ${error.message}`);
            return new serviceResponse<null>(false, 500, "Internal server error", null);
        }
    }

    /**
     * Get all selection histories for a section (admin view)
     * @param sectionId - Section ID
     */
    getSectionSelectionHistories = async (sectionId: string) => {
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
            logger.error(`Error retrieving section histories: ${error.message}`);
            return new serviceResponse<null>(false, 500, "Internal server error", null);
        }
    }

    /**
     * Admin: Change a user's current material selection
     * Removes the old material from current selection and history, then sets the new one
     * @param adminUserId - Admin user ID (for authorization)
     * @param targetUserId - The user whose selection is being changed
     * @param sectionId - Section ID
     * @param newMaterialId - New material ID to select
     */
    adminChangeMaterialSelection = async (
        adminUserId: string,
        targetUserId: string, 
        sectionId: string, 
        newMaterialId: string
    ) => {
        try {
            // Verify admin user
            const adminUser = await User.findById(adminUserId).select("role");
            if (!adminUser || adminUser.role !== "admin") {
                logger.error("User is not an admin");
                return new serviceResponse<null>(false, 403, "Only admins can change user selections", null);
            }

            if (!Types.ObjectId.isValid(targetUserId) || !Types.ObjectId.isValid(sectionId) || 
                !Types.ObjectId.isValid(newMaterialId)) {
                logger.error("Invalid ID format");
                return new serviceResponse<null>(false, 400, "Invalid ID format", null);
            }

            const userObjectId = new Types.ObjectId(targetUserId);
            const sectionObjectId = new Types.ObjectId(sectionId);
            const newMaterialObjectId = new Types.ObjectId(newMaterialId);

            // Verify section exists and is automatic_suggestions type
            const section = await CurriculumSection.findById(sectionId).select('automation automation_type');
            if (!section) {
                return new serviceResponse<null>(false, 404, "Section not found", null);
            }
            if (section.automation_type !== 'automatic_suggestions') {
                return new serviceResponse<null>(false, 400, "This feature is only available for sections with automatic suggestions automation", null);
            }

            // Get the current selection for this user
            const currentSection = await CurriculumSection.findOne(
                { _id: sectionObjectId, "materialSelected.userId": userObjectId },
                { "materialSelected.$": 1 }
            );

            let oldMaterialId: string | null = null;
            if (currentSection && currentSection.materialSelected && currentSection.materialSelected.length > 0) {
                oldMaterialId = currentSection.materialSelected[0].materialId.toString();
            }

            // Remove old selection from current materialSelected
            await CurriculumSection.updateOne(
                { _id: sectionObjectId },
                { $pull: { materialSelected: { userId: userObjectId } } }
            );

            // Add new selection to materialSelected
            await CurriculumSection.updateOne(
                { _id: sectionObjectId },
                {
                    $push: {
                        materialSelected: {
                            userId: userObjectId,
                            materialId: newMaterialObjectId,
                            selectedAt: new Date()
                        }
                    }
                }
            );

            // If there was an old material, remove it from history to allow reselection
            if (oldMaterialId) {
                await UserMaterialSelectionHistory.updateOne(
                    { userId: userObjectId, sectionId: sectionObjectId },
                    { $pull: { selections: { materialId: oldMaterialId } } }
                );
                logger.info(`Removed material ${oldMaterialId} from history for user ${targetUserId}`);
            }

            // Add new material to history (if not already there)
            const existingInHistory = await UserMaterialSelectionHistory.findOne({
                userId: userObjectId,
                sectionId: sectionObjectId,
                "selections.materialId": newMaterialObjectId
            });

            if (!existingInHistory) {
                await UserMaterialSelectionHistory.findOneAndUpdate(
                    { userId: userObjectId, sectionId: sectionObjectId },
                    {
                        $push: {
                            selections: {
                                materialId: newMaterialObjectId,
                                selectedAt: new Date()
                            }
                        }
                    },
                    { upsert: true }
                );
            }

            // Get updated section data
            const updatedSection = await CurriculumSection.findById(sectionId)
                .populate('materials')
                .populate({
                    path: 'materialSelected.userId',
                    model: 'Profile',
                    select: 'first_name last_name email'
                })
                .populate({
                    path: 'materialSelected.materialId',
                    select: 'title type'
                });

            logger.info(`Admin changed selection for user ${targetUserId} in section ${sectionId}: ${oldMaterialId} -> ${newMaterialId}`);
            return new serviceResponse<any>(true, 200, "Material selection changed successfully", {
                section: updatedSection,
                oldMaterialId: oldMaterialId?.toString(),
                newMaterialId
            });
        } catch (error: any) {
            logger.error(`Error changing material selection: ${error.message}`);
            return new serviceResponse<null>(false, 500, "Internal server error", null);
        }
    }

    /**
     * Admin: Remove a material from user's history (to allow reselection)
     * @param adminUserId - Admin user ID (for authorization)
     * @param targetUserId - The user whose history is being modified
     * @param sectionId - Section ID
     * @param materialId - Material ID to remove from history
     */
    adminRemoveFromHistory = async (
        adminUserId: string,
        targetUserId: string, 
        sectionId: string, 
        materialId: string
    ) => {
        try {
            // Verify admin user
            const adminUser = await User.findById(adminUserId).select("role");
            if (!adminUser || adminUser.role !== "admin") {
                logger.error("User is not an admin");
                return new serviceResponse<null>(false, 403, "Only admins can modify user history", null);
            }

            if (!Types.ObjectId.isValid(targetUserId) || !Types.ObjectId.isValid(sectionId) || 
                !Types.ObjectId.isValid(materialId)) {
                logger.error("Invalid ID format");
                return new serviceResponse<null>(false, 400, "Invalid ID format", null);
            }

            const result = await UserMaterialSelectionHistory.findOneAndUpdate(
                {
                    userId: new Types.ObjectId(targetUserId),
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

            logger.info(`Admin removed material ${materialId} from history for user ${targetUserId} in section ${sectionId}`);
            return new serviceResponse<any>(true, 200, "Material removed from history", result);
        } catch (error: any) {
            logger.error(`Error removing material from history: ${error.message}`);
            return new serviceResponse<null>(false, 500, "Internal server error", null);
        }
    }

    /**
     * Admin: Delete/clear a user's current material selection
     * @param adminUserId - Admin user ID (for authorization)
     * @param targetUserId - The user whose selection is being deleted
     * @param sectionId - Section ID
     */
    adminDeleteCurrentSelection = async (
        adminUserId: string,
        targetUserId: string, 
        sectionId: string
    ) => {
        try {
            // Verify admin user
            const adminUser = await User.findById(adminUserId).select("role");
            if (!adminUser || adminUser.role !== "admin") {
                logger.error("User is not an admin");
                return new serviceResponse<null>(false, 403, "Only admins can delete user selections", null);
            }

            if (!Types.ObjectId.isValid(targetUserId) || !Types.ObjectId.isValid(sectionId)) {
                logger.error("Invalid ID format");
                return new serviceResponse<null>(false, 400, "Invalid ID format", null);
            }

            const userObjectId = new Types.ObjectId(targetUserId);
            const sectionObjectId = new Types.ObjectId(sectionId);

            // Verify section exists and is automatic_suggestions type
            const section = await CurriculumSection.findById(sectionId).select('automation automation_type');
            if (!section) {
                return new serviceResponse<null>(false, 404, "Section not found", null);
            }
            if (section.automation_type !== 'automatic_suggestions') {
                return new serviceResponse<null>(false, 400, "This feature is only available for sections with automatic suggestions automation", null);
            }

            // Get the current selection before removing it
            const currentSection = await CurriculumSection.findOne(
                { _id: sectionObjectId, "materialSelected.userId": userObjectId },
                { "materialSelected.$": 1 }
            );

            let deletedMaterialId: string | null = null;
            if (currentSection && currentSection.materialSelected && currentSection.materialSelected.length > 0) {
                deletedMaterialId = currentSection.materialSelected[0].materialId.toString();
            }

            // Remove the user's selection from materialSelected
            await CurriculumSection.updateOne(
                { _id: sectionObjectId },
                { $pull: { materialSelected: { userId: userObjectId } } }
            );

            // Get updated section data
            const updatedSection = await CurriculumSection.findById(sectionId)
                .populate('materials')
                .populate({
                    path: 'materialSelected.userId',
                    model: 'Profile',
                    select: 'first_name last_name email'
                })
                .populate({
                    path: 'materialSelected.materialId',
                    select: 'title type'
                });

            logger.info(`Admin deleted current selection for user ${targetUserId} in section ${sectionId}`);
            return new serviceResponse<any>(true, 200, "Current selection deleted successfully", {
                section: updatedSection,
                deletedMaterialId: deletedMaterialId?.toString()
            });
        } catch (error: any) {
            logger.error(`Error deleting current selection: ${error.message}`);
            return new serviceResponse<null>(false, 500, "Internal server error", null);
        }
    }
}

export default CurriculumSectionRepository;
