import express from "express";
import courseController from "@/controller/course.controller";
import authenticate from "@/middleware/auth/auth.middleware";
import optionalAuthenticate from "@/middleware/auth/optional-auth.middleware";
import nextTokenMiddleware from "@/middleware/NextToken/nextTokenForCourse.middelware";
import upload from "@/middleware/multer/multer";

const router=express.Router();

router.post("/create-course",authenticate,upload.single('image'),courseController.createCourse);
router.get("/all-course",optionalAuthenticate,nextTokenMiddleware,courseController.getAllCourses);
router.get("/share/:token",optionalAuthenticate,courseController.getCourseByShareToken);
router.get("/course-by-id/:id",optionalAuthenticate,courseController.getCourseById);
router.post("/share-link/:id",authenticate,courseController.generateCourseShareLink);
router.get("/course-deletion-summary/:id",authenticate,courseController.getCourseDeletionSummary);
router.delete("/delete-course",authenticate,courseController.deleteCourse);
router.put("/update-course/:id",authenticate,upload.single('image'),courseController.updateCourse);

export default  router;
