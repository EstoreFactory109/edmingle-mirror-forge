import { Router } from "express";
import authenticate from "@/middleware/auth/auth.middleware";
import commonController from "@/controller/common.controller";
import nextTokenMiddlewareForUsers from "@/middleware/NextToken/nextTokenForUsers.middleware";

const router = Router();

router.post('/login', commonController.loginUser)

router.post('/forgot-password', commonController.forgotPassword)

router.post('/verify-forgot-password-otp', commonController.verifyForgotPasswordOtp)

router.post('/reset-password', commonController.resetPassword)

router.get('/get-all-users', authenticate, nextTokenMiddlewareForUsers, commonController.getAllUsers);

export default router;