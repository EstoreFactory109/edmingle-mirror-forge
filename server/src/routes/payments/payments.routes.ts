import { Router } from "express";
import paymentsController from "@/controller/payments.controller";
import authenticate from "@/middleware/auth/auth.middleware";

const router = Router();

router.post('/razorpay/order', authenticate, paymentsController.createOrder);
router.post('/razorpay/verify', authenticate, paymentsController.verifyPayment);

export default router;