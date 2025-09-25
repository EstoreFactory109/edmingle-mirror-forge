import express from "express";
import adminController from "@/controller/admin.controller";
import authenticate from "@/middleware/auth/auth.middleware";


const router = express.Router();

router.post("/login-admin",adminController.loginUser);

router.post("/create-admin", adminController.createUser);

router.get("/logout-admin", authenticate,adminController.logoutUser);

export default router ;