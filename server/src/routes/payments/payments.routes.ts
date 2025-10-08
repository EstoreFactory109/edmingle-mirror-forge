import { Router } from "express";
import paymentsController from "@/controller/payments.controller";
import authenticate from "@/middleware/auth/auth.middleware";

const router = Router();

router.post('/razorpay/order', authenticate, paymentsController.createOrder);
router.post('/razorpay/verify', authenticate, paymentsController.verifyPayment);

// Admin dashboard endpoints
router.get('/admin/all', authenticate, paymentsController.getAllPayments);
router.get('/admin/all-no-filter', authenticate, paymentsController.getAllPaymentsNoFilter);
router.get('/admin/stats', authenticate, paymentsController.getPaymentStats);
router.get('/admin/chart', authenticate, paymentsController.getPaymentChartData);

export default router;