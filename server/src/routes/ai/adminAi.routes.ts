import { Router } from "express";
import adminAiController from "@/controller/adminAi.controller";
import authenticate from "@/middleware/auth/auth.middleware";

const router = Router();

router.post("/admin/classify", authenticate, adminAiController.classifyQuestion);
router.post("/admin/ask", authenticate, adminAiController.ask);
router.post("/admin/execute", authenticate, adminAiController.execute);
router.post("/admin/disambiguate", authenticate, adminAiController.disambiguate);
router.get("/admin/search", authenticate, adminAiController.search);

export default router;
