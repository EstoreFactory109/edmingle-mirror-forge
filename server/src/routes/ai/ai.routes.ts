import { Router } from "express";
import aiController from "@/controller/ai.controller";

const router = Router();

router.post("/classify-service", aiController.classifyService);
router.post("/ask", aiController.askStudent);

export default router;
