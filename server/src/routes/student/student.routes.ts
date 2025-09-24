import express from "express";
import studentController from "@/controller/student.controller";


const router = express.Router();

router.post("/login-student",studentController.loginUser);

router.post("/create-student", studentController.createUser);

router.post("/logout-student", studentController.logoutUser);

export default router ;