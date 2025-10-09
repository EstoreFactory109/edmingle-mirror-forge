import express from "express";
import studentController from "@/controller/student.controller";
import authenticate from "@/middleware/auth/auth.middleware";
import nextTokenMiddlewareForStudent from "@/middleware/NextToken/nextTokenForStudent.middleware";


const router = express.Router();

router.post("/login-student",studentController.loginUser);

router.post("/create-student", studentController.createUser);

router.get("/logout-student", authenticate,studentController.logoutUser);

router.get("/get-all-students", authenticate, nextTokenMiddlewareForStudent, studentController.getAllStudents);

router.post("/verify-phone-number", studentController.verifyPhoneNumber);

router.post("/resend-otp", studentController.resendOTP);

router.post("/update-phone", studentController.updatePhoneNumber);

// Student profile routes
router.get("/profile", authenticate, studentController.getStudentProfile);
router.put("/profile", authenticate, studentController.updateStudentProfile);

// Student enrolled courses routes
router.get("/enrolled-courses", authenticate, studentController.getEnrolledCoursesWithBatches);

// Student payment history routes
router.get("/payment-history", authenticate, studentController.getStudentPaymentHistory);

export default router ;