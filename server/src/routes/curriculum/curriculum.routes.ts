import express from "express";
import curriculumController from "@/controller/curriculum.controller";
import authenticate from "@/middleware/auth/auth.middleware";
import optionalAuthenticate from "@/middleware/auth/optional-auth.middleware";

const router=express.Router();

// Curriculum Routes
router.post("/create-curriculum",authenticate,curriculumController.createCurriculum);
router.get("/curriculum-by-id/:id",optionalAuthenticate,curriculumController.getCurriculumById);
router.get("/curriculum-by-course/:course_id",optionalAuthenticate,curriculumController.getCurriculumsByCourseId);
router.put("/update-curriculum/:id",authenticate,curriculumController.updateCurriculum);
router.delete("/delete-curriculum",authenticate,curriculumController.deleteCurriculum);
router.get("/all-curriculum",curriculumController.getAllCurriculums);

//Section Controller
router.post("/create-section",authenticate,curriculumController.createSection);
router.get("/section-by-id/:id",optionalAuthenticate,curriculumController.getSectionById);
router.get("/section-by-curriculum/:curriculum_id",optionalAuthenticate,curriculumController.getSectionsByCurriculumId);
router.put("/update-section/:id",authenticate,curriculumController.updateSection);
router.put("/update-section-automation/:id",authenticate,curriculumController.updateSectionAutomation);
router.post("/cleanup-material-selected",optionalAuthenticate,curriculumController.cleanupMaterialSelected);
router.delete("/delete-section",authenticate,curriculumController.deleteSection);
router.get("/reorder-section",authenticate,curriculumController.reorderSections);
router.post("/enable-video-schedules-automation/:sectionId",authenticate,curriculumController.enableVideoSchedulesAutomation);
router.post("/enable-webinar-schedules-automation/:sectionId",authenticate,curriculumController.enableWebinarSchedulesAutomation);

//Materials Controllers
router.post("/materials-curriculum",authenticate,curriculumController.createMaterial);
router.get("/materials-by-id/:id",optionalAuthenticate,curriculumController.getMaterialById);
router.get("/materials-by-section/:section_id",optionalAuthenticate,curriculumController.getMaterialsBySectionId);
router.put("/update-materials/:id",authenticate,curriculumController.updateMaterial);
router.delete("/delete-materials",authenticate,curriculumController.deleteMaterial);
router.get("/reorder-materials",authenticate,curriculumController.reorderMaterials);

// Selection History Routes (for automatic_suggestions automation)
router.get("/selection-history/:sectionId",authenticate,curriculumController.getUserSelectionHistory);
router.get("/admin/section-histories/:sectionId",authenticate,curriculumController.getSectionSelectionHistories);
router.post("/admin/change-material-selection",authenticate,curriculumController.adminChangeMaterialSelection);
router.post("/admin/remove-from-history",authenticate,curriculumController.adminRemoveFromHistory);
router.post("/admin/delete-current-selection",authenticate,curriculumController.adminDeleteCurrentSelection);

export default  router;