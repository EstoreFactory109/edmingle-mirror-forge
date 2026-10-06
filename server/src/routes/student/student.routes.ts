import express from "express";
import studentController from "@/controller/student.controller";
import authenticate from "@/middleware/auth/auth.middleware";
import optionalAuthenticate from "@/middleware/auth/optional-auth.middleware";
import nextTokenMiddlewareForStudent from "@/middleware/NextToken/nextTokenForStudent.middleware";
import { funnelRegisterLimiter, otpSendLimiter, otpVerifyLimiter } from "@/middleware/rateLimit/otp.rateLimit";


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

// OTP endpoints are rate limited: they are unauthenticated, and for funnel
// accounts an OTP is the only credential that exists.
router.post("/verify-phone-number", otpVerifyLimiter, studentController.verifyPhoneNumber);

router.post("/resend-otp", otpSendLimiter, studentController.resendOTP);

// Login with OTP (phone-based, multi-country)
router.post("/login-otp", otpSendLimiter, studentController.sendLoginOtp);
router.post("/verify-login-otp", otpVerifyLimiter, studentController.verifyLoginOtp);

// ---------------------------------------------------------------------------
// Marketing funnel identity
// ---------------------------------------------------------------------------
// Public: this IS the registration boundary. Creates a passwordless student from
// a name + WhatsApp number and logs them in, but only for a number we have never
// seen — a known number gets requiresOtp instead of a session.
router.post("/funnel-register", funnelRegisterLimiter, optionalAuthenticate, studentController.funnelRegister);
// Authenticated: writes PII (the courier address) to a specific profile.
router.post("/funnel-profile", authenticate, studentController.funnelProfile);
// Post-purchase WhatsApp verification on the thank-you screen, which also lets
// the customer correct the number. Authenticated so the account comes from the
// token, and rate-limited like every other OTP path.
router.post("/funnel-phone-otp", authenticate, otpSendLimiter, studentController.funnelPhoneOtp);
router.post("/funnel-phone-verify", authenticate, otpVerifyLimiter, studentController.funnelPhoneVerify);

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