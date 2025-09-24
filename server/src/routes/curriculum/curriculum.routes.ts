import express from "express";
import curriculumController from "@/controller/curriculum.controller";

const router=express.Router();

// Curriculum Routes
router.post("/create-curriculum",curriculumController.createCurriculum);
router.get("/curriculum-by-id",curriculumController.getCurriculumById);
router.get("/curriculum-by-course",curriculumController.getCurriculumsByCourseId);
router.put("/update-curriculum",curriculumController.updateCurriculum);
router.delete("/delete-curriculum",curriculumController.deleteCurriculum);
router.get("/all-curriculum",curriculumController.getAllCurriculums);

//Section Controller
router.post("/create-section",curriculumController.createSection);
router.get("/section-by-id",curriculumController.getSectionById);
router.get("/section-by-curriculum",curriculumController.getSectionsByCurriculumId);
router.put("/update-section",curriculumController.updateSection);
router.delete("/delete-section",curriculumController.deleteSection);
router.get("/reorder-section",curriculumController.reorderSections);

//Materials Controllers
router.post("/materials-curriculum",curriculumController.createMaterial);
router.get("/materials-by-id",curriculumController.getMaterialById);
router.get("/materials-by-section",curriculumController.getMaterialsBySectionId);
router.put("/update-materials",curriculumController.updateMaterial);
router.delete("/delete-materials",curriculumController.deleteMaterial);
router.get("/reorder-materials",curriculumController.reorderMaterials);

export default  router;