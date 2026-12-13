import express from "express";
import whatsappLogController from "@/controller/whatsappLog.controller";
import authenticate from "@/middleware/auth/auth.middleware";

const router = express.Router();

// Admin-only WhatsApp send audit log (paginated). Admin role is enforced in the controller.
router.get("/", authenticate, whatsappLogController.getWhatsappLogs);
// Re-send a failed class link by hand. Admin role is enforced in the controller.
router.post("/:id/retry", authenticate, whatsappLogController.retryLog);

export default router;
