import express from "express";
import automationControlController from "@/controller/automationControl.controller";
import authenticate from "@/middleware/auth/auth.middleware";

const router = express.Router();

// Admin-only Automation Control Panel. Admin role is enforced in the controller.
router.get("/", authenticate, automationControlController.getAutomationSettings);
router.patch("/", authenticate, automationControlController.updateAutomationSetting);

export default router;
