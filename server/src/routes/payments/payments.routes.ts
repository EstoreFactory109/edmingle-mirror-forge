import { Router } from "express";
import paymentsController from "@/controller/payments.controller";
import authenticate from "@/middleware/auth/auth.middleware";

const router = Router();

router.post('/razorpay/order', authenticate, paymentsController.createOrder);
router.post('/razorpay/verify', authenticate, paymentsController.verifyPayment);

// Razorpay webhook (no authenticate — webhook signature is the auth).
// Configure in Razorpay dashboard: Settings → Webhooks → Add Webhook
//   URL:     https://app.pregnancy101.in/api/payments/razorpay/webhook
//   Events:  payment.captured (others optional)
//   Secret:  same value as RAZORPAY_WEBHOOK_SECRET env var
router.post('/razorpay/webhook', paymentsController.razorpayWebhook);

// Admin dashboard endpoints
router.get('/admin/all', authenticate, paymentsController.getAllPayments);
router.get('/admin/all-no-filter', authenticate, paymentsController.getAllPaymentsNoFilter);
router.get('/admin/stats', authenticate, paymentsController.getPaymentStats);
router.get('/admin/chart', authenticate, paymentsController.getPaymentChartData);

export default router;