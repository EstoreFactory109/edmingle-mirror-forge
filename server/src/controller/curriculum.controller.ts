import asyncHandler from "@/utils/asynchandler";
import asyncResponse from "@/utils/asyncResponse";
import asyncError from "@/utils/asyncError";
import { Request, Response } from "express";
import CurriculumService from "@/services/Curriculum/curriculum.service";
import logger from "@/utils/logger";
import "@/Types/requests.d";
import { filterByDisplay, shouldShowItem, filterCurriculumHierarchy } from "@/utils/displayFilter";
import { parseScheduleDate } from "@/utils/istDateUtils";

class CurriculumController {
    private service = new CurriculumService();

    // Curriculum Controllers
    createCurriculum = asyncHandler(async (req: Request, res: Response): Promise<Response> => {

        const userId = req.User?.userId;
        if(!userId){
            logger.error("User not authenticated");
            return res.status(401).json(new asyncError(401,"User not authenticated",[]));
        }
        
        const { course_id, name, display } = req.body;
        
        if (!course_id || !name) {
            logger.error("Course ID and name are required");
            return res.status(400).json(new asyncError(400, "Course ID and name are required", []));
        }

        const createCurriculumResponse = await this.service.createCurriculumService(course_id, name, userId, display);
        if (!createCurriculumResponse?.success) {
            logger.error("Curriculum could not be created");
            return res.status(createCurriculumResponse.status).json(new asyncError(createCurriculumResponse.status, createCurriculumResponse.message, []));
        }

        return res.status(createCurriculumResponse.status).json(new asyncResponse(createCurriculumResponse.status, createCurriculumResponse.message, createCurriculumResponse.data));
    });

    getCurriculumById = asyncHandler(async (req: Request, res: Response): Promise<Response> => {
        const { id } = req.params;
        const userRole = req.User?.role || 'student'; // Default to student if no role
        const userId = req.User?.userId; // Needed for per-user schedule visibility

        if (!id) {
            logger.error("Curriculum ID is required");
            return res.status(400).json(new asyncError(400, "Curriculum ID is required", []));
        }

        const getCurriculumResponse = await this.service.getCurriculumByIdService(id);
        if (!getCurriculumResponse?.success) {
            logger.error("Curriculum could not be retrieved");
            return res.status(getCurriculumResponse.status).json(new asyncError(getCurriculumResponse.status, getCurriculumResponse.message, []));
        }

        // Apply display filtering based on user role
        const filteredCurriculum = filterCurriculumHierarchy(getCurriculumResponse.data, userRole, userId);
        
        return res.status(getCurriculumResponse.status).json(new asyncResponse(getCurriculumResponse.status, getCurriculumResponse.message, filteredCurriculum));
    });

    getCurriculumsByCourseId = asyncHandler(async (req: Request, res: Response): Promise<Response> => {
        const { course_id } = req.params;
        const userRole = req.User?.role || 'student'; // Default to student if no role
        
        if (!course_id) {
            logger.error("Course ID is required");
            return res.status(400).json(new asyncError(400, "Course ID is required", []));
        }

        // Use the new filtered service method for better performance
        const getCurriculumsResponse = await this.service.getCurriculumsByCourseIdForUserService(course_id, userRole, req.User?.userId);
        if (!getCurriculumsResponse?.success) {
            logger.error("Curriculums could not be retrieved");
            return res.status(getCurriculumsResponse.status).json(new asyncError(getCurriculumsResponse.status, getCurriculumsResponse.message, []));
        }

        return res.status(getCurriculumsResponse.status).json(new asyncResponse(getCurriculumsResponse.status, getCurriculumsResponse.message, getCurriculumsResponse.data));
    });

    updateCurriculum = asyncHandler(async (req: Request, res: Response): Promise<Response> => {
        const userId = req.User?.userId;
        if(!userId){
            logger.error("User not authenticated");
            return res.status(401).json(new asyncError(401,"User not authenticated",[]));
        }
        const { id } = req.params;
        const {course_id,name,sectionCount,display} = req.body;
        
        
        if (!id) {
            logger.error("Curriculum ID is required");
            return res.status(400).json(new asyncError(400, "Curriculum ID is required", []));
        }

        const updateCurriculumResponse = await this.service.updateCurriculumService(id, userId, course_id,name,sectionCount,display);
        if (!updateCurriculumResponse?.success) {
            logger.error("Curriculum could not be updated");
            return res.status(updateCurriculumResponse.status).json(new asyncError(updateCurriculumResponse.status, updateCurriculumResponse.message, []));
        }

        return res.status(updateCurriculumResponse.status).json(new asyncResponse(updateCurriculumResponse.status, updateCurriculumResponse.message, updateCurriculumResponse.data));
    });

    deleteCurriculum = asyncHandler(async (req: Request, res: Response): Promise<Response> => {
        const { id } = req.body || req.params;
        
        if (!id) {
            logger.error("Curriculum ID is required");
            return res.status(400).json(new asyncError(400, "Curriculum ID is required", []));
        }

        const deleteCurriculumResponse = await this.service.deleteCurriculumService(id);
        if (!deleteCurriculumResponse?.success) {
            logger.error("Curriculum could not be deleted");
            return res.status(deleteCurriculumResponse.status).json(new asyncError(deleteCurriculumResponse.status, deleteCurriculumResponse.message, []));
        }

        return res.status(deleteCurriculumResponse.status).json(new asyncResponse(deleteCurriculumResponse.status, deleteCurriculumResponse.message, deleteCurriculumResponse.data));
    });

    getAllCurriculums = asyncHandler(async (req: Request, res: Response): Promise<Response> => {
        const page = parseInt(req.query.page as string) || 1;
        const limit = parseInt(req.query.limit as string) || 10;

        const getAllCurriculumsResponse = await this.service.getAllCurriculumsService(page, limit);
        if (!getAllCurriculumsResponse?.success) {
            logger.error("Curriculums could not be retrieved");
            return res.status(getAllCurriculumsResponse.status).json(new asyncError(getAllCurriculumsResponse.status, getAllCurriculumsResponse.message, []));
        }

        return res.status(getAllCurriculumsResponse.status).json(new asyncResponse(getAllCurriculumsResponse.status, getAllCurriculumsResponse.message, getAllCurriculumsResponse.data));
    });

    // Section Controllers
    createSection = asyncHandler(async (req: Request, res: Response): Promise<Response> => {
        const userId = req.User?.userId;
        if(!userId){
            logger.error("User not authenticated");
            return res.status(401).json(new asyncError(401,"User not authenticated",[]));
        }

        const { curriculum_id, name, description, is_prerequisite, section_order, display } = req.body;
        
        if (!curriculum_id || !name) {
            logger.error("Curriculum ID and name are required");
            return res.status(400).json(new asyncError(400, "Curriculum ID and name are required", []));
        }

        const createSectionResponse = await this.service.createSectionService(userId,curriculum_id, name, description, is_prerequisite, section_order, display);
        if (!createSectionResponse?.success) {
            logger.error("Section could not be created");
            return res.status(createSectionResponse.status).json(new asyncError(createSectionResponse.status, createSectionResponse.message, []));
        }

        return res.status(createSectionResponse.status).json(new asyncResponse(createSectionResponse.status, createSectionResponse.message, createSectionResponse.data));
    });

    getSectionById = asyncHandler(async (req: Request, res: Response): Promise<Response> => {
        const { id } = req.params;
        const userRole = req.User?.role || 'student'; // Default to student if no role
        
        if (!id) {
            logger.error("Section ID is required");
            return res.status(400).json(new asyncError(400, "Section ID is required", []));
        }

        const getSectionResponse = await this.service.getSectionByIdService(id);
        if (!getSectionResponse?.success) {
            logger.error("Section could not be retrieved");
            return res.status(getSectionResponse.status).json(new asyncError(getSectionResponse.status, getSectionResponse.message, []));
        }

        // Apply display filtering based on user role
        if (!shouldShowItem(getSectionResponse.data, userRole)) {
            return res.status(404).json(new asyncError(404, "Section not found", []));
        }

        return res.status(getSectionResponse.status).json(new asyncResponse(getSectionResponse.status, getSectionResponse.message, getSectionResponse.data));
    });

    getSectionsByCurriculumId = asyncHandler(async (req: Request, res: Response): Promise<Response> => {
        const { curriculum_id } = req.params;
        const userRole = req.User?.role || 'student'; // Default to student if no role
        
        if (!curriculum_id) {
            logger.error("Curriculum ID is required");
            return res.status(400).json(new asyncError(400, "Curriculum ID is required", []));
        }

        // Use the new filtered service method for better performance
        const getSectionsResponse = await this.service.getSectionsByCurriculumIdForUserService(curriculum_id, userRole);
        if (!getSectionsResponse?.success) {
            logger.error("Sections could not be retrieved");
            return res.status(getSectionsResponse.status).json(new asyncError(getSectionsResponse.status, getSectionsResponse.message, []));
        }

        return res.status(getSectionsResponse.status).json(new asyncResponse(getSectionsResponse.status, getSectionsResponse.message, getSectionsResponse.data));
    });

    updateSection = asyncHandler(async (req: Request, res: Response): Promise<Response> => {

        const userId = req.User?.userId;
        if(!userId){
            logger.error("User not authenticated");
            return res.status(401).json(new asyncError(401,"User not authenticated",[]));
        }
        const { id } = req.params;
        const updateData = req.body;
        
        if (!id) {
            logger.error("Section ID is required");
            return res.status(400).json(new asyncError(400, "Section ID is required", []));
        }

        const updateSectionResponse = await this.service.updateSectionService(id, userId, updateData);
        if (!updateSectionResponse?.success) {
            logger.error("Section could not be updated");
            return res.status(updateSectionResponse.status).json(new asyncError(updateSectionResponse.status, updateSectionResponse.message, []));
        }

        return res.status(updateSectionResponse.status).json(new asyncResponse(updateSectionResponse.status, updateSectionResponse.message, updateSectionResponse.data));
    });

    updateSectionAutomation = asyncHandler(async (req: Request, res: Response): Promise<Response> => {
        const userId = req.User?.userId;
        if(!userId){
            logger.error("User not authenticated");
            return res.status(401).json(new asyncError(401,"User not authenticated",[]));
        }
        
        const { id } = req.params;
        const automationData = req.body;
        
        if (!id) {
            logger.error("Section ID is required");
            return res.status(400).json(new asyncError(400, "Section ID is required", []));
        }

        if (!automationData || Object.keys(automationData).length === 0) {
            logger.error("Automation data is required");
            return res.status(400).json(new asyncError(400, "Automation data is required", []));
        }

        const updateAutomationResponse = await this.service.updateSectionAutomationService(id, userId, automationData);
        if (!updateAutomationResponse?.success) {
            logger.error("Section automation could not be updated");
            return res.status(updateAutomationResponse.status).json(new asyncError(updateAutomationResponse.status, updateAutomationResponse.message, []));
        }

        return res.status(updateAutomationResponse.status).json(new asyncResponse(updateAutomationResponse.status, updateAutomationResponse.message, updateAutomationResponse.data));
    });

    cleanupMaterialSelected = asyncHandler(async (req: Request, res: Response): Promise<Response> => {
        const { curriculum_id } = req.query;
        
        const cleanupResponse = await this.service.cleanupMaterialSelectedService(curriculum_id as string);
        if (!cleanupResponse?.success) {
            logger.error("Material cleanup could not be completed");
            return res.status(cleanupResponse.status).json(new asyncError(cleanupResponse.status, cleanupResponse.message, []));
        }

        return res.status(cleanupResponse.status).json(new asyncResponse(cleanupResponse.status, cleanupResponse.message, cleanupResponse.data));
    });

    deleteSection = asyncHandler(async (req: Request, res: Response): Promise<Response> => {
        const { id } = req.body;
        
        if (!id) {
            logger.error("Section ID is required");
            return res.status(400).json(new asyncError(400, "Section ID is required", []));
        }

        const deleteSectionResponse = await this.service.deleteSectionService(id);
        if (!deleteSectionResponse?.success) {
            logger.error("Section could not be deleted");
            return res.status(deleteSectionResponse.status).json(new asyncError(deleteSectionResponse.status, deleteSectionResponse.message, []));
        }

        return res.status(deleteSectionResponse.status).json(new asyncResponse(deleteSectionResponse.status, deleteSectionResponse.message, deleteSectionResponse.data));
    });

    reorderSections = asyncHandler(async (req: Request, res: Response): Promise<Response> => {
        const { curriculum_id } = req.params;
        const { sectionOrders } = req.body;
        
        if (!curriculum_id || !sectionOrders || !Array.isArray(sectionOrders)) {
            logger.error("Curriculum ID and section orders array are required");
            return res.status(400).json(new asyncError(400, "Curriculum ID and section orders array are required", []));
        }

        const reorderSectionsResponse = await this.service.reorderSectionsService(curriculum_id, sectionOrders);
        if (!reorderSectionsResponse?.success) {
            logger.error("Sections could not be reordered");
            return res.status(reorderSectionsResponse.status).json(new asyncError(reorderSectionsResponse.status, reorderSectionsResponse.message, []));
        }

        return res.status(reorderSectionsResponse.status).json(new asyncResponse(reorderSectionsResponse.status, reorderSectionsResponse.message, reorderSectionsResponse.data));
    });

    // Material Controllers
    createMaterial = asyncHandler(async (req: Request, res: Response): Promise<Response> => {

        const userId = req.User?.userId;
        if(!userId){
            logger.error("User not authenticated");
            return res.status(401).json(new asyncError(401,"User not authenticated",[]));
        }

        const { section_id, title, type, description, url, content, is_required, material_order, display, automate, schedule_type, schedule_date, schedule_days, user_display_dates, webinar_link, webinar_link_mode, webinar_schedule_type, webinar_schedule_date, webinar_schedule_days } = req.body;

        if (!section_id || !title) {
            logger.error("Section ID and title are required");
            return res.status(400).json(new asyncError(400, "Section ID and title are required", []));
        }

        const createMaterialResponse = await this.service.createMaterialService(userId,section_id, title, type, description, url, content, is_required, material_order, display, automate, parseScheduleDate(schedule_date), user_display_dates, schedule_type, schedule_days, webinar_link, webinar_link_mode, webinar_schedule_type, parseScheduleDate(webinar_schedule_date), webinar_schedule_days);
        if (!createMaterialResponse?.success) {
            logger.error("Material could not be created");
            return res.status(createMaterialResponse.status).json(new asyncError(createMaterialResponse.status, createMaterialResponse.message, []));
        }

        return res.status(createMaterialResponse.status).json(new asyncResponse(createMaterialResponse.status, createMaterialResponse.message, createMaterialResponse.data));
    });

    getMaterialById = asyncHandler(async (req: Request, res: Response): Promise<Response> => {
        const { id } = req.params;
        const userRole = req.User?.role || 'student'; // Default to student if no role
        
        if (!id) {
            logger.error("Material ID is required");
            return res.status(400).json(new asyncError(400, "Material ID is required", []));
        }

        const getMaterialResponse = await this.service.getMaterialByIdService(id);
        if (!getMaterialResponse?.success) {
            logger.error("Material could not be retrieved");
            return res.status(getMaterialResponse.status).json(new asyncError(getMaterialResponse.status, getMaterialResponse.message, []));
        }

        // Apply display filtering based on user role
        if (!shouldShowItem(getMaterialResponse.data, userRole)) {
            return res.status(404).json(new asyncError(404, "Material not found", []));
        }

        return res.status(getMaterialResponse.status).json(new asyncResponse(getMaterialResponse.status, getMaterialResponse.message, getMaterialResponse.data));
    });

    getMaterialsBySectionId = asyncHandler(async (req: Request, res: Response): Promise<Response> => {
        const { section_id } = req.params;
        const userRole = req.User?.role || 'student'; // Default to student if no role
        const userId = req.User?.userId; // Needed for per-user schedule visibility

        if (!section_id) {
            logger.error("Section ID is required");
            return res.status(400).json(new asyncError(400, "Section ID is required", []));
        }

        // Use the new filtered service method for better performance
        const getMaterialsResponse = await this.service.getMaterialsBySectionIdForUserService(section_id, userRole, userId);
        if (!getMaterialsResponse?.success) {
            logger.error("Materials could not be retrieved");
            return res.status(getMaterialsResponse.status).json(new asyncError(getMaterialsResponse.status, getMaterialsResponse.message, []));
        }

        return res.status(getMaterialsResponse.status).json(new asyncResponse(getMaterialsResponse.status, getMaterialsResponse.message, getMaterialsResponse.data));
    });

    updateMaterial = asyncHandler(async (req: Request, res: Response): Promise<Response> => {

        const userId = req.User?.userId;
        if(!userId){
            logger.error("User not authenticated");
            return res.status(401).json(new asyncError(401,"User not authenticated",[]));
        }
        const { id } = req.params;
        const updateData = req.body;
        
        if (!id) {
            logger.error("Material ID is required");
            return res.status(400).json(new asyncError(400, "Material ID is required", []));
        }

        // Convert schedule_date string to Date if provided (date-only strings are anchored to IST midnight)
        if (updateData.schedule_date && typeof updateData.schedule_date === 'string') {
            updateData.schedule_date = parseScheduleDate(updateData.schedule_date);
        }

        // Same for the webinar send date (webinar_schedules_for_students)
        if (updateData.webinar_schedule_date && typeof updateData.webinar_schedule_date === 'string') {
            updateData.webinar_schedule_date = parseScheduleDate(updateData.webinar_schedule_date);
        }

        const updateMaterialResponse = await this.service.updateMaterialService(id, userId, updateData);
        if (!updateMaterialResponse?.success) {
            logger.error("Material could not be updated");
            return res.status(updateMaterialResponse.status).json(new asyncError(updateMaterialResponse.status, updateMaterialResponse.message, []));
        }

        return res.status(updateMaterialResponse.status).json(new asyncResponse(updateMaterialResponse.status, updateMaterialResponse.message, updateMaterialResponse.data));
    });

    deleteMaterial = asyncHandler(async (req: Request, res: Response): Promise<Response> => {
        const { id } = req.body;
        
        if (!id) {
            logger.error("Material ID is required");
            return res.status(400).json(new asyncError(400, "Material ID is required", []));
        }

        const deleteMaterialResponse = await this.service.deleteMaterialService(id);
        if (!deleteMaterialResponse?.success) {
            logger.error("Material could not be deleted");
            return res.status(deleteMaterialResponse.status).json(new asyncError(deleteMaterialResponse.status, deleteMaterialResponse.message, []));
        }

        return res.status(deleteMaterialResponse.status).json(new asyncResponse(deleteMaterialResponse.status, deleteMaterialResponse.message, deleteMaterialResponse.data));
    });

    reorderMaterials = asyncHandler(async (req: Request, res: Response): Promise<Response> => {
        const { section_id } = req.params;
        const { materialOrders } = req.body;
        
        if (!section_id || !materialOrders || !Array.isArray(materialOrders)) {
            logger.error("Section ID and material orders array are required");
            return res.status(400).json(new asyncError(400, "Section ID and material orders array are required", []));
        }

        const reorderMaterialsResponse = await this.service.reorderMaterialsService(section_id, materialOrders);
        if (!reorderMaterialsResponse?.success) {
            logger.error("Materials could not be reordered");
            return res.status(reorderMaterialsResponse.status).json(new asyncError(reorderMaterialsResponse.status, reorderMaterialsResponse.message, []));
        }

        return res.status(reorderMaterialsResponse.status).json(new asyncResponse(reorderMaterialsResponse.status, reorderMaterialsResponse.message, reorderMaterialsResponse.data));
    });

    enableVideoSchedulesAutomation = asyncHandler(async (req: Request, res: Response): Promise<Response> => {
        const userId = req.User?.userId;
        if (!userId) {
            logger.error("User not authenticated");
            return res.status(401).json(new asyncError(401, "User not authenticated", []));
        }

        const { sectionId } = req.params;
        
        if (!sectionId) {
            logger.error("Section ID is required");
            return res.status(400).json(new asyncError(400, "Section ID is required", []));
        }

        const enableAutomationResponse = await this.service.enableVideoSchedulesAutomationService(sectionId, userId);
        if (!enableAutomationResponse?.success) {
            logger.error("Video schedules automation could not be enabled");
            return res.status(enableAutomationResponse.status).json(new asyncError(enableAutomationResponse.status, enableAutomationResponse.message, []));
        }

        return res.status(enableAutomationResponse.status).json(new asyncResponse(enableAutomationResponse.status, enableAutomationResponse.message, enableAutomationResponse.data));
    });

    enableWebinarSchedulesAutomation = asyncHandler(async (req: Request, res: Response): Promise<Response> => {
        const userId = req.User?.userId;
        if (!userId) {
            logger.error("User not authenticated");
            return res.status(401).json(new asyncError(401, "User not authenticated", []));
        }

        const { sectionId } = req.params;

        if (!sectionId) {
            logger.error("Section ID is required");
            return res.status(400).json(new asyncError(400, "Section ID is required", []));
        }

        const enableAutomationResponse = await this.service.enableWebinarSchedulesAutomationService(sectionId, userId);
        if (!enableAutomationResponse?.success) {
            logger.error("Webinar schedules automation could not be enabled");
            return res.status(enableAutomationResponse.status).json(new asyncError(enableAutomationResponse.status, enableAutomationResponse.message, []));
        }

        return res.status(enableAutomationResponse.status).json(new asyncResponse(enableAutomationResponse.status, enableAutomationResponse.message, enableAutomationResponse.data));
    });

    // Selection History Controllers
    getUserSelectionHistory = asyncHandler(async (req: Request, res: Response): Promise<Response> => {
        const userId = req.User?.userId;
        if (!userId) {
            logger.error("User not authenticated");
            return res.status(401).json(new asyncError(401, "User not authenticated", []));
        }

        const { sectionId } = req.params;
        
        if (!sectionId) {
            logger.error("Section ID is required");
            return res.status(400).json(new asyncError(400, "Section ID is required", []));
        }

        const historyResponse = await this.service.getUserSelectionHistoryService(userId, sectionId);
        if (!historyResponse?.success) {
            logger.error("Could not retrieve selection history");
            return res.status(historyResponse.status).json(new asyncError(historyResponse.status, historyResponse.message, []));
        }

        return res.status(historyResponse.status).json(new asyncResponse(historyResponse.status, historyResponse.message, historyResponse.data));
    });

    getSectionSelectionHistories = asyncHandler(async (req: Request, res: Response): Promise<Response> => {
        const userId = req.User?.userId;
        const userRole = req.User?.role;
        
        if (!userId) {
            logger.error("User not authenticated");
            return res.status(401).json(new asyncError(401, "User not authenticated", []));
        }

        // Only allow admin to view all histories
        if (userRole !== 'admin') {
            logger.error("Only admins can view section histories");
            return res.status(403).json(new asyncError(403, "Only admins can view section histories", []));
        }

        const { sectionId } = req.params;
        
        if (!sectionId) {
            logger.error("Section ID is required");
            return res.status(400).json(new asyncError(400, "Section ID is required", []));
        }

        const historiesResponse = await this.service.getSectionSelectionHistoriesService(sectionId);
        if (!historiesResponse?.success) {
            logger.error("Could not retrieve section histories");
            return res.status(historiesResponse.status).json(new asyncError(historiesResponse.status, historiesResponse.message, []));
        }

        return res.status(historiesResponse.status).json(new asyncResponse(historiesResponse.status, historiesResponse.message, historiesResponse.data));
    });

    adminChangeMaterialSelection = asyncHandler(async (req: Request, res: Response): Promise<Response> => {
        const adminUserId = req.User?.userId;
        const userRole = req.User?.role;
        
        if (!adminUserId) {
            logger.error("User not authenticated");
            return res.status(401).json(new asyncError(401, "User not authenticated", []));
        }

        if (userRole !== 'admin') {
            logger.error("Only admins can change user selections");
            return res.status(403).json(new asyncError(403, "Only admins can change user selections", []));
        }

        const { targetUserId, sectionId, newMaterialId } = req.body;
        
        if (!targetUserId || !sectionId || !newMaterialId) {
            logger.error("Target user ID, section ID, and new material ID are required");
            return res.status(400).json(new asyncError(400, "Target user ID, section ID, and new material ID are required", []));
        }

        const changeResponse = await this.service.adminChangeMaterialSelectionService(
            adminUserId,
            targetUserId,
            sectionId,
            newMaterialId
        );
        
        if (!changeResponse?.success) {
            logger.error("Could not change material selection");
            return res.status(changeResponse.status).json(new asyncError(changeResponse.status, changeResponse.message, []));
        }

        return res.status(changeResponse.status).json(new asyncResponse(changeResponse.status, changeResponse.message, changeResponse.data));
    });

    adminRemoveFromHistory = asyncHandler(async (req: Request, res: Response): Promise<Response> => {
        const adminUserId = req.User?.userId;
        const userRole = req.User?.role;
        
        if (!adminUserId) {
            logger.error("User not authenticated");
            return res.status(401).json(new asyncError(401, "User not authenticated", []));
        }

        if (userRole !== 'admin') {
            logger.error("Only admins can modify user history");
            return res.status(403).json(new asyncError(403, "Only admins can modify user history", []));
        }

        const { targetUserId, sectionId, materialId } = req.body;
        
        if (!targetUserId || !sectionId || !materialId) {
            logger.error("Target user ID, section ID, and material ID are required");
            return res.status(400).json(new asyncError(400, "Target user ID, section ID, and material ID are required", []));
        }

        const removeResponse = await this.service.adminRemoveFromHistoryService(
            adminUserId,
            targetUserId,
            sectionId,
            materialId
        );
        
        if (!removeResponse?.success) {
            logger.error("Could not remove from history");
            return res.status(removeResponse.status).json(new asyncError(removeResponse.status, removeResponse.message, []));
        }

        return res.status(removeResponse.status).json(new asyncResponse(removeResponse.status, removeResponse.message, removeResponse.data));
    });

    adminDeleteCurrentSelection = asyncHandler(async (req: Request, res: Response): Promise<Response> => {
        const adminUserId = req.User?.userId;
        const userRole = req.User?.role;
        
        if (!adminUserId) {
            logger.error("User not authenticated");
            return res.status(401).json(new asyncError(401, "User not authenticated", []));
        }

        if (userRole !== 'admin') {
            logger.error("Only admins can delete user selections");
            return res.status(403).json(new asyncError(403, "Only admins can delete user selections", []));
        }

        const { targetUserId, sectionId } = req.body;
        
        if (!targetUserId || !sectionId) {
            logger.error("Target user ID and section ID are required");
            return res.status(400).json(new asyncError(400, "Target user ID and section ID are required", []));
        }

        const deleteResponse = await this.service.adminDeleteCurrentSelectionService(
            adminUserId,
            targetUserId,
            sectionId
        );
        
        if (!deleteResponse?.success) {
            logger.error("Could not delete current selection");
            return res.status(deleteResponse.status).json(new asyncError(deleteResponse.status, deleteResponse.message, []));
        }

        return res.status(deleteResponse.status).json(new asyncResponse(deleteResponse.status, deleteResponse.message, deleteResponse.data));
    });
}

export default new CurriculumController();
