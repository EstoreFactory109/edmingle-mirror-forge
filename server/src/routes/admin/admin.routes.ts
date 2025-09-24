import express from "express";
import adminController from "@/controller/admin.controller";


const router = express.Router();

router.post("/login-admin",adminController.loginUser);

router.post("/create-admin", adminController.createUser);

router.post("/logout-admin", adminController.logoutUser);

export default router ;