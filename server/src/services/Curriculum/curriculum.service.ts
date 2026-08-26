import CurriculumRepository from "@/repository/Curriculum/curriculum.repository";
import CurriculumSectionRepository from "@/repository/Curriculum/curriculum_section.repository";
import CurriculumMaterialRepository from "@/repository/Curriculum/curriculum_material.repository";
import logger from "@/utils/logger";
import serviceResponse from "@/utils/serviceResponse";
import { filterByDisplay, filterCurriculumHierarchy, filterMaterialsBySchedule } from "@/utils/displayFilter";

class CurriculumService {
    private curriculumRepository: CurriculumRepository;
    private sectionRepository: CurriculumSectionRepository;
    private materialRepository: CurriculumMaterialRepository;

    constructor() {
        this.curriculumRepository = new CurriculumRepository();
        this.sectionRepository = new CurriculumSectionRepository();
        this.materialRepository = new CurriculumMaterialRepository();
    }

    // Curriculum Services
    createCurriculumService = async (course_id: string, name: string, created_from: string, display: string = 'all') => {
        try {
            if (!course_id || !name) {
                logger.error("Course ID and name are required");
                return new serviceResponse<null>(false, 400, "Course ID and name are required", null);
            }

            return await this.curriculumRepository.createCurriculum(course_id, name, created_from, display);
        } catch (error: any) {
            logger.error(`Error in createCurriculumService: ${error.message}`);
            return new serviceResponse<null>(false, 500, "Internal server error", null);
        }
    }

    getCurriculumByIdService = async (id: string) => {
        try {
            if (!id) {
                logger.error("Curriculum ID is required");
                return new serviceResponse<null>(false, 400, "Curriculum ID is required", null);
            }

            return await this.curriculumRepository.getCurriculumById(id);
        } catch (error: any) {
            logger.error(`Error in getCurriculumByIdService: ${error.message}`);
            return new serviceResponse<null>(false, 500, "Internal server error", null);
        }
    }

    getCurriculumsByCourseIdService = async (course_id: string) => {
        try {
            if (!course_id) {
                logger.error("Course ID is required");
                return new serviceResponse<null>(false, 400, "Course ID is required", null);
            }

            return await this.curriculumRepository.getCurriculumsByCourseId(course_id);
        } catch (error: any) {
            logger.error(`Error in getCurriculumsByCourseIdService: ${error.message}`);
            return new serviceResponse<null>(false, 500, "Internal server error", null);
        }
    }

    // New method for role-based curriculum filtering
    getCurriculumsByCourseIdForUserService = async (course_id: string, userRole: string = 'student', userId?: string | null) => {
        try {
            if (!course_id) {
                logger.error("Course ID is required");
                return new serviceResponse<null>(false, 400, "Course ID is required", null);
            }

            const curriculumsResponse = await this.curriculumRepository.getCurriculumsByCourseId(course_id);
            if (!curriculumsResponse?.success) {
                return curriculumsResponse;
            }

            // Apply display + schedule filtering to each curriculum and its sections/materials
            const filteredCurriculums = curriculumsResponse.data.map((curriculum: any) =>
                filterCurriculumHierarchy(curriculum, userRole, userId)
            ).filter((curriculum: any) => curriculum !== null); // Remove null curriculums
            
            return new serviceResponse<any>(true, 200, "Filtered curriculums retrieved successfully", filteredCurriculums);
        } catch (error: any) {
            logger.error(`Error in getCurriculumsByCourseIdForUserService: ${error.message}`);
            return new serviceResponse<null>(false, 500, "Internal server error", null);
        }
    }

    updateCurriculumService = async (id: string, userId: string, course_id: string, name: string, sectionCount: number, display?: 'all' | 'trainer' | 'student' | 'none') => {
        try {
            if (!id) {
                logger.error("Curriculum ID is required");
                return new serviceResponse<null>(false, 400, "Curriculum ID is required", null);
            }

            // Remove fields that shouldn't be updated directly
           

            return await this.curriculumRepository.updateCurriculum(id, userId, course_id, name,  sectionCount, display);
        } catch (error: any) {
            logger.error(`Error in updateCurriculumService: ${error.message}`);
            return new serviceResponse<null>(false, 500, "Internal server error", null);
        }
    }

    deleteCurriculumService = async (id: string) => {
        try {
            if (!id) {
                logger.error("Curriculum ID is required");
                return new serviceResponse<null>(false, 400, "Curriculum ID is required", null);
            }

            // First, get the curriculum to verify it exists
            const curriculumResponse = await this.curriculumRepository.getCurriculumById(id);
            if (!curriculumResponse?.success) {
                return curriculumResponse;
            }

            // Get all sections for this curriculum by querying directly (more reliable than relying on populated array)
            const sectionsResponse = await this.sectionRepository.getSectionsByCurriculumId(id);
            if (sectionsResponse?.success && sectionsResponse.data && sectionsResponse.data.length > 0) {
                // Delete all sections and their materials
                for (const section of sectionsResponse.data) {
                    await this.deleteSectionService(section._id);
                }
            }

            return await this.curriculumRepository.deleteCurriculum(id);
        } catch (error: any) {
            logger.error(`Error in deleteCurriculumService: ${error.message}`);
            return new serviceResponse<null>(false, 500, "Internal server error", null);
        }
    }

    getAllCurriculumsService = async (page: number = 1, limit: number = 10) => {
        try {
            if (page < 1 || limit < 1) {
                logger.error("Page and limit must be positive numbers");
                return new serviceResponse<null>(false, 400, "Page and limit must be positive numbers", null);
            }

            return await this.curriculumRepository.getAllCurriculums(page, limit);
        } catch (error: any) {
            logger.error(`Error in getAllCurriculumsService: ${error.message}`);
            return new serviceResponse<null>(false, 500, "Internal server error", null);
        }
    }

    // Section Services
    createSectionService = async (userId: string,curriculum_id: string, name: string, description?: string, is_prerequisite?: boolean, section_order?: number, display: string = 'all') => {
        try {
            if (!curriculum_id || !name) {
                logger.error("Curriculum ID and name are required");
                return new serviceResponse<null>(false, 400, "Curriculum ID and name are required", null);
            }

            return await this.sectionRepository.createSection(userId,curriculum_id, name, description, is_prerequisite, section_order, display);
        } catch (error: any) {
            logger.error(`Error in createSectionService: ${error.message}`);
            return new serviceResponse<null>(false, 500, "Internal server error", null);
        }
    }

    getSectionByIdService = async (id: string) => {
        try {
            if (!id) {
                logger.error("Section ID is required");
                return new serviceResponse<null>(false, 400, "Section ID is required", null);
            }

            return await this.sectionRepository.getSectionById(id);
        } catch (error: any) {
            logger.error(`Error in getSectionByIdService: ${error.message}`);
            return new serviceResponse<null>(false, 500, "Internal server error", null);
        }
    }

    getSectionsByCurriculumIdService = async (curriculum_id: string) => {
        try {
            if (!curriculum_id) {
                logger.error("Curriculum ID is required");
                return new serviceResponse<null>(false, 400, "Curriculum ID is required", null);
            }

            return await this.sectionRepository.getSectionsByCurriculumId(curriculum_id);
        } catch (error: any) {
            logger.error(`Error in getSectionsByCurriculumIdService: ${error.message}`);
            return new serviceResponse<null>(false, 500, "Internal server error", null);
        }
    }

    // New method for role-based section filtering
    getSectionsByCurriculumIdForUserService = async (curriculum_id: string, userRole: string = 'student') => {
        try {
            if (!curriculum_id) {
                logger.error("Curriculum ID is required");
                return new serviceResponse<null>(false, 400, "Curriculum ID is required", null);
            }

            const sectionsResponse = await this.sectionRepository.getSectionsByCurriculumId(curriculum_id);
            if (!sectionsResponse?.success) {
                return sectionsResponse;
            }

            // Apply display filtering based on user role
            const filteredSections = filterByDisplay(sectionsResponse.data, userRole);
            
            return new serviceResponse<any>(true, 200, "Filtered sections retrieved successfully", filteredSections);
        } catch (error: any) {
            logger.error(`Error in getSectionsByCurriculumIdForUserService: ${error.message}`);
            return new serviceResponse<null>(false, 500, "Internal server error", null);
        }
    }

    updateSectionService = async (id: string, userId: string, updateData: any) => {
        try {
            if (!id) {
                logger.error("Section ID is required");
                return new serviceResponse<null>(false, 400, "Section ID is required", null);
            }

            // Remove fields that shouldn't be updated directly
            const { _id, createdAt, updatedAt, materials, ...allowedUpdates } = updateData;

            if (Object.keys(allowedUpdates).length === 0) {
                logger.error("No valid fields to update");
                return new serviceResponse<null>(false, 400, "No valid fields to update", null);
            }

            return await this.sectionRepository.updateSection(id, userId, allowedUpdates);
        } catch (error: any) {
            logger.error(`Error in updateSectionService: ${error.message}`);
            return new serviceResponse<null>(false, 500, "Internal server error", null);
        }
    }

    updateSectionAutomationService = async (id: string, userId: string, automationData: any) => {
        try {
            if (!id) {
                logger.error("Section ID is required");
                return new serviceResponse<null>(false, 400, "Section ID is required", null);
            }

            if (!automationData || typeof automationData !== 'object') {
                logger.error("Automation data is required");
                return new serviceResponse<null>(false, 400, "Automation data is required", null);
            }

            return await this.sectionRepository.updateSectionAutomation(id, userId, automationData);
        } catch (error: any) {
            logger.error(`Error in updateSectionAutomationService: ${error.message}`);
            return new serviceResponse<null>(false, 500, "Internal server error", null);
        }
    }

    cleanupMaterialSelectedService = async (curriculumId?: string) => {
        try {
            return await this.sectionRepository.cleanupMaterialSelectedOutsideRange(curriculumId);
        } catch (error: any) {
            logger.error(`Error in cleanupMaterialSelectedService: ${error.message}`);
            return new serviceResponse<null>(false, 500, "Internal server error", null);
        }
    }

    deleteSectionService = async (id: string) => {
        try {
            if (!id) {
                logger.error("Section ID is required");
                return new serviceResponse<null>(false, 400, "Section ID is required", null);
            }

            // First, get the section to find all materials
            const sectionResponse = await this.sectionRepository.getSectionById(id);
            if (!sectionResponse?.success) {
                return sectionResponse;
            }

            const section = sectionResponse.data;
            
            // Delete all materials in this section
            if (section.materials && section.materials.length > 0) {
                for (const material of section.materials) {
                    await this.deleteMaterialService(material._id);
                }
            }

            return await this.sectionRepository.deleteSection(id);
        } catch (error: any) {
            logger.error(`Error in deleteSectionService: ${error.message}`);
            return new serviceResponse<null>(false, 500, "Internal server error", null);
        }
    }

    reorderSectionsService = async (curriculum_id: string, sectionOrders: Array<{ id: string, order: number }>) => {
        try {
            if (!curriculum_id || !sectionOrders || sectionOrders.length === 0) {
                logger.error("Curriculum ID and section orders are required");
                return new serviceResponse<null>(false, 400, "Curriculum ID and section orders are required", null);
            }

            return await this.sectionRepository.reorderSections(curriculum_id, sectionOrders);
        } catch (error: any) {
            logger.error(`Error in reorderSectionsService: ${error.message}`);
            return new serviceResponse<null>(false, 500, "Internal server error", null);
        }
    }

    // Material Services
    createMaterialService = async (userId: string,section_id: string, title: string, type?: string, description?: string, url?: string, content?: string, is_required?: boolean, material_order?: number, display: string = 'all', automate?: boolean, schedule_date?: Date, user_display_dates?: any[], schedule_type?: string, schedule_days?: string[], webinar_link?: string, webinar_link_mode?: string, webinar_schedule_type?: string, webinar_schedule_date?: Date, webinar_schedule_days?: string[]) => {
        try {
            if (!section_id || !title) {
                logger.error("Section ID and title are required");
                return new serviceResponse<null>(false, 400, "Section ID and title are required", null);
            }

            return await this.materialRepository.createMaterial(userId,section_id, title, type, description, url, content, is_required, material_order, display, automate, schedule_date, user_display_dates, schedule_type, schedule_days, webinar_link, webinar_link_mode, webinar_schedule_type, webinar_schedule_date, webinar_schedule_days);
        } catch (error: any) {
            logger.error(`Error in createMaterialService: ${error.message}`);
            return new serviceResponse<null>(false, 500, "Internal server error", null);
        }
    }

    getMaterialByIdService = async (id: string) => {
        try {
            if (!id) {
                logger.error("Material ID is required");
                return new serviceResponse<null>(false, 400, "Material ID is required", null);
            }

            return await this.materialRepository.getMaterialById(id);
        } catch (error: any) {
            logger.error(`Error in getMaterialByIdService: ${error.message}`);
            return new serviceResponse<null>(false, 500, "Internal server error", null);
        }
    }

    getMaterialsBySectionIdService = async (section_id: string) => {
        try {
            if (!section_id) {
                logger.error("Section ID is required");
                return new serviceResponse<null>(false, 400, "Section ID is required", null);
            }

            return await this.materialRepository.getMaterialsBySectionId(section_id);
        } catch (error: any) {
            logger.error(`Error in getMaterialsBySectionIdService: ${error.message}`);
            return new serviceResponse<null>(false, 500, "Internal server error", null);
        }
    }

    // New method for role-based material filtering
    getMaterialsBySectionIdForUserService = async (section_id: string, userRole: string = 'student', userId?: string | null) => {
        try {
            if (!section_id) {
                logger.error("Section ID is required");
                return new serviceResponse<null>(false, 400, "Section ID is required", null);
            }

            const materialsResponse = await this.materialRepository.getMaterialsBySectionId(section_id);
            if (!materialsResponse?.success) {
                return materialsResponse;
            }

            // Apply display filtering based on user role
            const filteredMaterials = filterByDisplay(materialsResponse.data, userRole);

            // Enforce schedule/automation visibility server-side so future materials
            // are never sent to the client. Admins are exempt (they configure the
            // schedules); trainers are exempt too EXCEPT on video_schedules_for_trainers
            // sections, where the whole point is to surface only the current day's
            // video. filterMaterialsBySchedule owns that role logic, so we call it for
            // everyone except admins and let it decide.
            let scheduleFilteredMaterials = filteredMaterials;
            if (userRole !== 'admin') {
                const sectionResponse = await this.sectionRepository.getSectionById(section_id);
                const section = sectionResponse?.success ? sectionResponse.data : null;
                scheduleFilteredMaterials = filterMaterialsBySchedule(filteredMaterials, section, userRole, userId);
            }

            return new serviceResponse<any>(true, 200, "Filtered materials retrieved successfully", scheduleFilteredMaterials);
        } catch (error: any) {
            logger.error(`Error in getMaterialsBySectionIdForUserService: ${error.message}`);
            return new serviceResponse<null>(false, 500, "Internal server error", null);
        }
    }

    updateMaterialService = async (id: string, userId: string, updateData: any) => {
        try {
            if (!id) {
                logger.error("Material ID is required");
                return new serviceResponse<null>(false, 400, "Material ID is required", null);
            }

            // Remove fields that shouldn't be updated directly
            const { _id, createdAt, updatedAt, ...allowedUpdates } = updateData;

            if (Object.keys(allowedUpdates).length === 0) {
                logger.error("No valid fields to update");
                return new serviceResponse<null>(false, 400, "No valid fields to update", null);
            }

            return await this.materialRepository.updateMaterial(id, userId, allowedUpdates);
        } catch (error: any) {
            logger.error(`Error in updateMaterialService: ${error.message}`);
            return new serviceResponse<null>(false, 500, "Internal server error", null);
        }
    }

    deleteMaterialService = async (id: string) => {
        try {
            if (!id) {
                logger.error("Material ID is required");
                return new serviceResponse<null>(false, 400, "Material ID is required", null);
            }

            return await this.materialRepository.deleteMaterial(id);
        } catch (error: any) {
            logger.error(`Error in deleteMaterialService: ${error.message}`);
            return new serviceResponse<null>(false, 500, "Internal server error", null);
        }
    }

    reorderMaterialsService = async (section_id: string, materialOrders: Array<{ id: string, order: number }>) => {
        try {
            if (!section_id || !materialOrders || materialOrders.length === 0) {
                logger.error("Section ID and material orders are required");
                return new serviceResponse<null>(false, 400, "Section ID and material orders are required", null);
            }

            return await this.materialRepository.reorderMaterials(section_id, materialOrders);
        } catch (error: any) {
            logger.error(`Error in reorderMaterialsService: ${error.message}`);
            return new serviceResponse<null>(false, 500, "Internal server error", null);
        }
    }

    enableVideoSchedulesAutomationService = async (sectionId: string, userId: string) => {
        try {
            if (!sectionId) {
                logger.error("Section ID is required");
                return new serviceResponse<null>(false, 400, "Section ID is required", null);
            }

            if (!userId) {
                logger.error("User ID is required");
                return new serviceResponse<null>(false, 400, "User ID is required", null);
            }

            return await this.sectionRepository.enableVideoSchedulesAutomation(sectionId, userId);
        } catch (error: any) {
            logger.error(`Error in enableVideoSchedulesAutomationService: ${error.message}`);
            return new serviceResponse<null>(false, 500, "Internal server error", null);
        }
    }

    enableWebinarSchedulesAutomationService = async (sectionId: string, userId: string) => {
        try {
            if (!sectionId) {
                logger.error("Section ID is required");
                return new serviceResponse<null>(false, 400, "Section ID is required", null);
            }

            if (!userId) {
                logger.error("User ID is required");
                return new serviceResponse<null>(false, 400, "User ID is required", null);
            }

            return await this.sectionRepository.enableWebinarSchedulesAutomation(sectionId, userId);
        } catch (error: any) {
            logger.error(`Error in enableWebinarSchedulesAutomationService: ${error.message}`);
            return new serviceResponse<null>(false, 500, "Internal server error", null);
        }
    }

    // Selection History Services
    getUserSelectionHistoryService = async (userId: string, sectionId: string) => {
        try {
            if (!userId || !sectionId) {
                logger.error("User ID and Section ID are required");
                return new serviceResponse<null>(false, 400, "User ID and Section ID are required", null);
            }

            return await this.sectionRepository.getUserSelectionHistory(userId, sectionId);
        } catch (error: any) {
            logger.error(`Error in getUserSelectionHistoryService: ${error.message}`);
            return new serviceResponse<null>(false, 500, "Internal server error", null);
        }
    }

    getSectionSelectionHistoriesService = async (sectionId: string) => {
        try {
            if (!sectionId) {
                logger.error("Section ID is required");
                return new serviceResponse<null>(false, 400, "Section ID is required", null);
            }

            return await this.sectionRepository.getSectionSelectionHistories(sectionId);
        } catch (error: any) {
            logger.error(`Error in getSectionSelectionHistoriesService: ${error.message}`);
            return new serviceResponse<null>(false, 500, "Internal server error", null);
        }
    }

    adminChangeMaterialSelectionService = async (
        adminUserId: string,
        targetUserId: string,
        sectionId: string,
        newMaterialId: string
    ) => {
        try {
            if (!adminUserId || !targetUserId || !sectionId || !newMaterialId) {
                logger.error("Admin user ID, target user ID, section ID, and new material ID are required");
                return new serviceResponse<null>(false, 400, "All parameters are required", null);
            }

            return await this.sectionRepository.adminChangeMaterialSelection(
                adminUserId,
                targetUserId,
                sectionId,
                newMaterialId
            );
        } catch (error: any) {
            logger.error(`Error in adminChangeMaterialSelectionService: ${error.message}`);
            return new serviceResponse<null>(false, 500, "Internal server error", null);
        }
    }

    adminRemoveFromHistoryService = async (
        adminUserId: string,
        targetUserId: string,
        sectionId: string,
        materialId: string
    ) => {
        try {
            if (!adminUserId || !targetUserId || !sectionId || !materialId) {
                logger.error("Admin user ID, target user ID, section ID, and material ID are required");
                return new serviceResponse<null>(false, 400, "All parameters are required", null);
            }

            return await this.sectionRepository.adminRemoveFromHistory(
                adminUserId,
                targetUserId,
                sectionId,
                materialId
            );
        } catch (error: any) {
            logger.error(`Error in adminRemoveFromHistoryService: ${error.message}`);
            return new serviceResponse<null>(false, 500, "Internal server error", null);
        }
    }

    adminDeleteCurrentSelectionService = async (
        adminUserId: string,
        targetUserId: string,
        sectionId: string
    ) => {
        try {
            if (!adminUserId || !targetUserId || !sectionId) {
                logger.error("Admin user ID, target user ID, and section ID are required");
                return new serviceResponse<null>(false, 400, "All parameters are required", null);
            }

            return await this.sectionRepository.adminDeleteCurrentSelection(
                adminUserId,
                targetUserId,
                sectionId
            );
        } catch (error: any) {
            logger.error(`Error in adminDeleteCurrentSelectionService: ${error.message}`);
            return new serviceResponse<null>(false, 500, "Internal server error", null);
        }
    }
}

export default CurriculumService;
