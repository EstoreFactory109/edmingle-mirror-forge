import express from "express";
import courseController from "@/controller/course.controller";

const router=express.Router();

router.post("/create-course",courseController.createCourse);
router.get("/all-course",courseController.getAllCourses);
router.get("/course-by-id",courseController.getCourseById);
router.delete("/delete-course",courseController.deleteCourse);
router.put("/update-category",courseController.updateCourse);

export default  router;