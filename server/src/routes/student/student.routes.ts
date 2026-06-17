import express from "express";
import studentController from "@/controller/student.controller";
import authenticate from "@/middleware/auth/auth.middleware";
import optionalAuthenticate from "@/middleware/auth/optional-auth.middleware";
import nextTokenMiddlewareForStudent from "@/middleware/NextToken/nextTokenForStudent.middleware";


const router = express.Router();

router.post("/login-student",studentController.loginUser);

// Use optional auth so we can detect if admin is creating the user
// If admin creates user, they will be pre-verified (no OTP needed)
router.post("/create-student", optionalAuthenticate, studentController.createUser);

router.get("/logout-student", authenticate,studentController.logoutUser);

router.get("/get-all-students", authenticate, nextTokenMiddlewareForStudent, studentController.getAllStudents);

// Search students route - MUST come before /:id route
router.get("/search", authenticate, studentController.searchStudents);

// Student profile routes - MUST come before /:id route
router.get("/profile", authenticate, studentController.getStudentProfile);
router.put("/profile", authenticate, studentController.updateStudentProfile);

// Student enrolled courses routes - MUST come before /:id route
router.get("/enrolled-courses", authenticate, studentController.getEnrolledCoursesWithBatches);

// Student payment history routes - MUST come before /:id route
router.get("/payment-history", authenticate, studentController.getStudentPaymentHistory);

// Student password verification routes - MUST come before /:id route
router.post("/verify-current-password", authenticate, studentController.verifyCurrentPassword);

// Student password change routes - MUST come before /:id route
router.post("/change-password", authenticate, studentController.changePassword);

router.post("/verify-phone-number", studentController.verifyPhoneNumber);

router.post("/resend-otp", studentController.resendOTP);

// Login with OTP (phone-based, multi-country)
router.post("/login-otp", studentController.sendLoginOtp);
router.post("/verify-login-otp", studentController.verifyLoginOtp);

router.post("/update-phone", studentController.updatePhoneNumber);

// Parameterized route MUST be last
router.get("/:id", authenticate, studentController.getStudentById);

// Admin: update a student's details by id (admin-only check is in the controller)
router.put("/:id", authenticate, studentController.updateStudentById);

// Admin: reset a student's password by id (admin-only check is in the controller)
router.post("/:id/reset-password", authenticate, studentController.adminResetStudentPassword);

// Student deletion routes
router.delete("/:id", authenticate, studentController.deleteStudent);
router.delete("/bulk/delete", authenticate, studentController.deleteMultipleStudents);

// Test route to verify server is working (no auth required)
router.get("/test", (req, res) => {
    res.json({ success: true, message: "Student routes are working" });
});

export default router ;