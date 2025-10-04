import { Router } from "express";
import mandatoryInfoController from "@/controller/mandatoryInfo.controller";

const router = Router();

// Route to update mandatory info (phone and pregnancy stage)
// This route doesn't require authentication as it's part of the signup flow
router.post("/update", mandatoryInfoController.updateMandatoryInfo);

export default router;
