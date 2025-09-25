import express from "express";
import studentController from "@/controller/student.controller";
import authenticate from "@/middleware/auth/auth.middleware";


const router = express.Router();

router.post("/login-student",studentController.loginUser);

router.post("/create-student", studentController.createUser);

router.get("/logout-student", authenticate,studentController.logoutUser);

export default router ;