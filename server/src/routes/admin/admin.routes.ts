import express from "express";
import adminController from "@/controller/admin.controller";
import AdminEnrollmentController from "@/controller/adminEnrollment.controller";
import impersonationController from "@/controller/impersonation.controller";
import videoAuditController from "@/controller/videoAudit.controller";
import authenticate from "@/middleware/auth/auth.middleware";
import requireRole from "@/middleware/auth/requireRole.middleware";


const router = express.Router();

router.post("/login-admin",adminController.loginUser);

router.post("/create-admin", adminController.createUser);

router.get("/logout-admin", authenticate,adminController.logoutUser);

// Admin profile routes
router.get("/profile", authenticate, adminController.getAdminProfile);
router.put("/profile", authenticate, adminController.updateAdminProfile);

// Admin password routes
router.post("/verify-current-password", authenticate, adminController.verifyCurrentPassword);
router.post("/change-password", authenticate, adminController.changePassword);

// Admin user management routes
router.patch("/users/:userId/add-course", authenticate, AdminEnrollmentController.addCourseToUser);

// Impersonation ("login as user"): start is admin-only; exit is authorized by the
// impersonation token's own `act` claim (so the impersonated session can step back out).
router.post("/impersonation/start/:userId", authenticate, requireRole('admin'), impersonationController.start);
router.post("/impersonation/exit", authenticate, impersonationController.exit);

// Curriculum video health audit (admin-triggered, runs in the background).
router.post("/video-audit/run", authenticate, requireRole('admin'), videoAuditController.run);
router.get("/video-audit/status", authenticate, requireRole('admin'), videoAuditController.status);
router.get("/video-audit/result", authenticate, requireRole('admin'), videoAuditController.result);

export default router ;