import express from "express";
import curriculumController from "@/controller/curriculum.controller";
import authenticate from "@/middleware/auth/auth.middleware";

const router=express.Router();

// Curriculum Routes
router.post("/create-curriculum",authenticate,curriculumController.createCurriculum);
router.get("/curriculum-by-id",curriculumController.getCurriculumById);
router.get("/curriculum-by-course",curriculumController.getCurriculumsByCourseId);
router.put("/update-curriculum",authenticate,curriculumController.updateCurriculum);
router.delete("/delete-curriculum",authenticate,curriculumController.deleteCurriculum);
router.get("/all-curriculum",curriculumController.getAllCurriculums);

//Section Controller
router.post("/create-section",authenticate,curriculumController.createSection);
router.get("/section-by-id",curriculumController.getSectionById);
router.get("/section-by-curriculum",curriculumController.getSectionsByCurriculumId);
router.put("/update-section",curriculumController.updateSection);
router.delete("/delete-section",curriculumController.deleteSection);
router.get("/reorder-section",curriculumController.reorderSections);

//Materials Controllers
router.post("/materials-curriculum",authenticate,curriculumController.createMaterial);
router.get("/materials-by-id",curriculumController.getMaterialById);
router.get("/materials-by-section",curriculumController.getMaterialsBySectionId);
router.put("/update-materials",curriculumController.updateMaterial);
router.delete("/delete-materials",curriculumController.deleteMaterial);
router.get("/reorder-materials",curriculumController.reorderMaterials);

export default  router;