import express from "express";
import adminController from "@/controller/admin.controller";


const router = express.Router();

router.post("/login-admin",adminController.loginUser);

export default router ;