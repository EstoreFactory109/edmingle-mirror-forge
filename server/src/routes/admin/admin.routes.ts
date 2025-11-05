import express from "express";
import adminController from "@/controller/admin.controller";
import AdminEnrollmentController from "@/controller/adminEnrollment.controller";
import authenticate from "@/middleware/auth/auth.middleware";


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

export default router ;