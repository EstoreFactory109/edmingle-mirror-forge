import { ICurriculumMaterialRepository } from "@/Types/repository.Types";
import logger from "@/utils/logger";
import serviceResponse from "@/utils/serviceResponse";
import CurriculumMaterial from "@/models/Curriculum/curriculum_materials.model";
import CurriculumSection from "@/models/Curriculum/curriculum_sections.model";
import { Types } from "mongoose";
import User from "@/models/Profile/profile.model";
import { parseScheduleDate, sanitizeScheduleDays, sanitizeWeekInterval } from "@/utils/istDateUtils";
import { webinarButtonSuffix, type WebinarLinkMode } from "@/services/Whatsapp/sendWebinarReminder.service";

/**
 * Warn at save time when a webinar link won't produce a "Join Now" button.
 *
 * The approved WhatsApp templates bake in a fixed base URL and append only the
 * trailing segment, so a link under a different base silently falls back to the
 * live-class template (link inline in the body) at send time. Logging here means
 * the mistake surfaces when an admin saves it, not weeks later when it sends.
 */
const warnIfWebinarLinkOffBase = (webinarLink: string, mode: WebinarLinkMode): void => {
    if (!webinarButtonSuffix(webinarLink, mode)) {
        logger.warn(
            `Webinar link "${webinarLink}" (mode "${mode}") is not under the configured button base — ` +
            `WhatsApp sends for this material will fall back to the live-class template with the link inline in the body`
        );
    }
};

class CurriculumMaterialRepository implements ICurriculumMaterialRepository {

    createMaterial = async (userId: string,section_id: string, title: string, type: string = 'other', description?: string, url?: string, content?: string, is_required: boolean = false, material_order: number = 0, display: string = 'all', automate?: boolean, schedule_date?: Date, user_display_dates?: any[], schedule_type?: string, schedule_days?: string[], webinar_link?: string, webinar_link_mode?: string, webinar_schedule_type?: string, webinar_schedule_date?: Date, webinar_schedule_days?: string[]) => {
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

            // Normalize day-wise schedule fields
            // 'date' (default) = fixed calendar date, 'day' = recurring IST weekday(s)
            const materialScheduleType = schedule_type === 'day' ? 'day' : 'date';
            const materialScheduleDays = materialScheduleType === 'day' ? sanitizeScheduleDays(schedule_days) : [];
            if (automate === true && materialScheduleType === 'day' && materialScheduleDays.length === 0) {
                logger.error("Day-wise automation requires at least one valid weekday");
                return new serviceResponse<null>(false, 400, "At least one valid weekday is required for day-wise scheduling", null);
            }

            // Normalize the webinar-send fields (webinar_schedules_for_students).
            // Independent of the automate/schedule_* fields above — a webinar
            // material drives a WhatsApp send, not dashboard visibility.
            const webinarLink = (webinar_link || '').trim();
            const webinarLinkMode = webinar_link_mode === 'multiple' ? 'multiple' : 'single';
            const webinarScheduleType = webinar_schedule_type === 'day' ? 'day' : 'date';
            const webinarScheduleDays = webinarScheduleType === 'day' ? sanitizeScheduleDays(webinar_schedule_days) : [];
            const webinarScheduleDate = webinarScheduleType === 'date' ? (webinar_schedule_date || undefined) : undefined;
            if (webinarLink) {
                warnIfWebinarLinkOffBase(webinarLink, webinarLinkMode);
            }

            // If section has monthly_schedule automation, set automate to true
            let shouldAutomate = automate !== undefined ? automate : false;
            let materialScheduleDate = schedule_date || undefined;

            if (section.automation && section.automation_type === 'monthly_schedule') {
                shouldAutomate = true;
                // For monthly_schedule, we don't need schedule_date (we use user_display_dates instead)
                // But the model requires it when automate is true, so set a default far future date
                if (!materialScheduleDate) {
                    materialScheduleDate = new Date();
                    materialScheduleDate.setFullYear(materialScheduleDate.getFullYear() + 10);
                }
                logger.info(`[Monthly Schedule] Setting automate: true for new material in section ${section_id} with monthly_schedule`);
            }

            // Prepare user_display_dates for monthly_schedule
            // (date-only strings are anchored to IST midnight by parseScheduleDate)
            let processedUserDisplayDates: any[] = [];
            if (user_display_dates && Array.isArray(user_display_dates) && user_display_dates.length > 0) {
                processedUserDisplayDates = user_display_dates
                    .map((entry: any) => ({
                        user_id: new Types.ObjectId(typeof entry.user_id === 'string' ? entry.user_id : entry.user_id._id || entry.user_id),
                        display_date: parseScheduleDate(entry.display_date)
                    }))
                    .filter((entry: any) => entry.display_date !== undefined);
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
                schedule_type: materialScheduleType,
                schedule_date: materialScheduleDate,
                schedule_days: materialScheduleDays,
                user_display_dates: processedUserDisplayDates,
                webinar_link: webinarLink || undefined,
                webinar_link_mode: webinarLinkMode,
                webinar_schedule_type: webinarScheduleType,
                webinar_schedule_date: webinarScheduleDate,
                webinar_schedule_days: webinarScheduleDays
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

            // If monthly_schedule and user_display_dates provided, trigger cascading to subsequent materials
            if (section.automation && section.automation_type === 'monthly_schedule' && processedUserDisplayDates.length > 0) {
                try {
                    const { adjustSubsequentMaterials } = await import('@/services/Enrollment/monthlyScheduleAutomation.service');
                    const entry = processedUserDisplayDates[0];
                    const userIdStr = entry.user_id.toString();
                    await adjustSubsequentMaterials(material._id.toString(), userIdStr, entry.display_date);
                    logger.info(`[Monthly Schedule] Successfully cascaded dates from new material ${material._id} for user ${userIdStr}`);
                } catch (error: any) {
                    logger.error(`Error adjusting subsequent materials after create for material ${material._id}: ${error.message}`);
                }
            }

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

            // Normalize day-wise schedule fields if provided
            if (updateData.schedule_type !== undefined) {
                updateData.schedule_type = updateData.schedule_type === 'day' ? 'day' : 'date';
            }
            if (updateData.schedule_days !== undefined) {
                updateData.schedule_days = sanitizeScheduleDays(updateData.schedule_days);
            }
            if (updateData.schedule_week_interval !== undefined) {
                updateData.schedule_week_interval = sanitizeWeekInterval(updateData.schedule_week_interval);
            }
            if (updateData.schedule_anchor_date !== undefined) {
                // Date-only strings anchor to IST midnight; empty/invalid clears it.
                updateData.schedule_anchor_date = parseScheduleDate(updateData.schedule_anchor_date) ?? null;
            }
            if (updateData.schedule_type === 'day') {
                const daysAfterUpdate = updateData.schedule_days !== undefined ? updateData.schedule_days : undefined;
                if (daysAfterUpdate !== undefined && daysAfterUpdate.length === 0) {
                    logger.error("Day-wise automation requires at least one valid weekday");
                    return new serviceResponse<null>(false, 400, "At least one valid weekday is required for day-wise scheduling", null);
                }
            }

            // Send state is owned by the webinar cron alone — never accept it from a
            // client, or a caller could suppress a send or force a duplicate one.
            delete updateData.webinar_sent_date;
            delete updateData.webinar_sent_student_ids;

            // Normalize the webinar-send fields if provided
            if (updateData.webinar_link !== undefined) {
                updateData.webinar_link = (updateData.webinar_link || '').trim();
            }
            if (updateData.webinar_link_mode !== undefined) {
                updateData.webinar_link_mode = updateData.webinar_link_mode === 'multiple' ? 'multiple' : 'single';
            }
            if (updateData.webinar_schedule_type !== undefined) {
                updateData.webinar_schedule_type = updateData.webinar_schedule_type === 'day' ? 'day' : 'date';
            }
            if (updateData.webinar_schedule_days !== undefined) {
                updateData.webinar_schedule_days = sanitizeScheduleDays(updateData.webinar_schedule_days);
            }
            if (updateData.webinar_schedule_type === 'day') {
                // A day-wise webinar with no weekday would silently never send.
                if (Array.isArray(updateData.webinar_schedule_days) && updateData.webinar_schedule_days.length === 0) {
                    logger.error("Day-wise webinar scheduling requires at least one valid weekday");
                    return new serviceResponse<null>(false, 400, "At least one valid weekday is required for day-wise webinar scheduling", null);
                }
                updateData.webinar_schedule_date = undefined;
            }
            if (updateData.webinar_link) {
                warnIfWebinarLinkOffBase(updateData.webinar_link, updateData.webinar_link_mode === 'multiple' ? 'multiple' : 'single');
            }

            // Get the material before update to compare user_display_dates
            const oldMaterial = await CurriculumMaterial.findById(id);
            if (!oldMaterial) {
                logger.error(`Curriculum material not found with ID: ${id}`);
                return new serviceResponse<null>(false, 404, "Curriculum material not found", null);
            }
            
            const oldUserDisplayDates = oldMaterial.user_display_dates || [];
            
            // Handle user_display_dates update separately to properly update array elements
            let userDisplayDatesToUpdate: any = null;
            let userIdForAdjustment: string | null = null;
            let newDisplayDateForAdjustment: Date | null = null;
            
            if (updateData.user_display_dates && Array.isArray(updateData.user_display_dates)) {
                // Extract user_display_dates from updateData
                userDisplayDatesToUpdate = updateData.user_display_dates;
                
                // Remove user_display_dates from updateData to handle it separately
                const { user_display_dates, ...restUpdateData } = updateData;
                updateData = restUpdateData;
                
                // Helper to normalize user_id to string regardless of format
                const extractUserId = (uid: any): string => {
                    if (typeof uid === 'string') return uid;
                    if (typeof uid === 'object' && uid._id) return uid._id.toString();
                    return uid.toString();
                };
                
                // Find which user's date changed by comparing with old data
                for (const newEntry of userDisplayDatesToUpdate) {
                    if (!newEntry.user_id || !newEntry.display_date) continue;

                    const userId = extractUserId(newEntry.user_id);

                    const newDate = parseScheduleDate(newEntry.display_date);
                    if (!newDate) continue;

                    // Find the old entry for this user
                    const oldEntry = oldUserDisplayDates.find((entry: any) => {
                        if (!entry.user_id) return false;
                        return extractUserId(entry.user_id) === userId;
                    });

                    // Check if date changed (or if it's a new entry)
                    const dateChanged = !oldEntry ||
                        (oldEntry.display_date &&
                         new Date(oldEntry.display_date).getTime() !== newDate.getTime());

                    if (dateChanged) {
                        userIdForAdjustment = userId;
                        newDisplayDateForAdjustment = newDate;
                        logger.info(`[Monthly Schedule] Detected date change for user ${userId}: old=${oldEntry?.display_date || 'none'} -> new=${newDate.toISOString()}`);
                        break;
                    }
                }
            }

            // Update the material (without user_display_dates first)
            let material = await CurriculumMaterial.findByIdAndUpdate(
                id,
                updateData,
                { new: true, runValidators: true }
            ).populate('section_id', 'name curriculum_id');

            if (!material) {
                logger.error(`Curriculum material not found with ID: ${id}`);
                return new serviceResponse<null>(false, 404, "Curriculum material not found", null);
            }

            // Now update user_display_dates by merging incoming entries into the
            // current array and writing it once (a single atomic update per material,
            // instead of one round trip per entry)
            if (userDisplayDatesToUpdate && Array.isArray(userDisplayDatesToUpdate)) {
                // Helper to normalize user_id to string regardless of format
                const extractUid = (uid: any): string => {
                    if (typeof uid === 'string') return uid;
                    if (typeof uid === 'object' && uid._id) return uid._id.toString();
                    return uid.toString();
                };

                // Re-fetch current state to merge against the latest data
                const freshMaterial = await CurriculumMaterial.findById(id);
                const mergedEntries: any[] = (freshMaterial?.user_display_dates || []).map((entry: any) => ({
                    user_id: entry.user_id,
                    display_date: entry.display_date
                }));

                for (const newEntry of userDisplayDatesToUpdate) {
                    if (!newEntry.user_id || !newEntry.display_date) continue;

                    const userId = extractUid(newEntry.user_id);
                    const displayDate = parseScheduleDate(newEntry.display_date);
                    if (!displayDate) {
                        logger.warn(`[Monthly Schedule] Skipping invalid display date for material ${id}, user ${userId}`);
                        continue;
                    }

                    const userDisplayEntry = {
                        user_id: new Types.ObjectId(userId),
                        display_date: displayDate
                    };

                    const existingIndex = mergedEntries.findIndex((entry: any) => {
                        if (!entry.user_id) return false;
                        return extractUid(entry.user_id) === userId;
                    });

                    if (existingIndex >= 0) {
                        mergedEntries[existingIndex] = userDisplayEntry;
                        logger.info(`[Monthly Schedule] Updated existing display date for material ${id}, user ${userId}`);
                    } else {
                        mergedEntries.push(userDisplayEntry);
                        logger.info(`[Monthly Schedule] Added new display date for material ${id}, user ${userId}`);
                    }
                }

                await CurriculumMaterial.findByIdAndUpdate(
                    id,
                    { $set: { user_display_dates: mergedEntries } },
                    { new: true, runValidators: true }
                );

                // Re-fetch the material to get updated user_display_dates
                material = await CurriculumMaterial.findById(id)
                    .populate('section_id', 'name curriculum_id')
                    .populate('user_display_dates.user_id', 'first_name last_name email');
            }

            // Adjust subsequent materials if a date was changed (await to ensure cascading completes before response)
            if (userIdForAdjustment && newDisplayDateForAdjustment) {
                try {
                    const { adjustSubsequentMaterials } = await import('@/services/Enrollment/monthlyScheduleAutomation.service');
                    await adjustSubsequentMaterials(id, userIdForAdjustment, newDisplayDateForAdjustment);
                    logger.info(`[Monthly Schedule] Successfully cascaded date changes from material ${id} for user ${userIdForAdjustment}`);
                } catch (error: any) {
                    logger.error(`Error adjusting subsequent materials for material ${id}, user ${userIdForAdjustment}: ${error.message}`);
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
