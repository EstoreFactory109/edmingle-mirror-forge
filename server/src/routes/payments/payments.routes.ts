import { Router } from "express";
import paymentsController from "@/controller/payments.controller";
import authenticate from "@/middleware/auth/auth.middleware";
import requireRole from "@/middleware/auth/requireRole.middleware";
import subscriptionsController from "@/controller/subscriptions.controller";

const router = Router();

router.post('/razorpay/order', authenticate, paymentsController.createOrder);
router.post('/razorpay/verify', authenticate, paymentsController.verifyPayment);

// Razorpay webhook (no authenticate — webhook signature is the auth).
// Configure in Razorpay dashboard: Settings → Webhooks → Add Webhook
//   URL:     https://app.pregnancy101.in/api/payments/razorpay/webhook
//   Events:  payment.captured, payment.failed, refund.processed, and the
//            subscription.* events (authenticated, activated, charged, pending,
//            halted, cancelled, completed, paused, resumed, updated) — the
//            subscription ones are REQUIRED for UPI Autopay: without them no
//            recurring debit is ever recorded.
//   Secret:  same value as RAZORPAY_WEBHOOK_SECRET env var
router.post('/razorpay/webhook', paymentsController.razorpayWebhook);

// ---------------------------------------------------------------------------
// Recurring billing (UPI Autopay mandates)
// ---------------------------------------------------------------------------
// The client sends no amounts to any of these; everything financial is resolved
// server-side. `:localId` is always OUR Mongo id, never a Razorpay id, and each
// lookup is scoped by owner in the same query so an IDOR cannot leak another
// customer's mandate.
router.post('/razorpay/subscription', authenticate, subscriptionsController.createSubscription);
router.post('/razorpay/subscription/verify', authenticate, subscriptionsController.verifySubscription);
router.get('/razorpay/subscription/:localId/status', authenticate, subscriptionsController.getStatus);
router.post('/razorpay/subscription/:localId/tracked', authenticate, subscriptionsController.markTracked);
router.get('/subscriptions/mine', authenticate, subscriptionsController.getMine);
router.post('/subscriptions/:localId/cancel', authenticate, subscriptionsController.cancel);

// Admin mandate views. requireRole here because the four legacy /admin/*
// endpoints below are authenticate-only, which is a pre-existing gap worth not
// repeating.
router.get('/admin/subscriptions', authenticate, requireRole('admin'), subscriptionsController.listForAdmin);
router.get('/admin/subscriptions/health', authenticate, requireRole('admin'), subscriptionsController.health);

// Admin dashboard endpoints
router.get('/admin/all', authenticate, paymentsController.getAllPayments);
router.get('/admin/all-no-filter', authenticate, paymentsController.getAllPaymentsNoFilter);
router.get('/admin/stats', authenticate, paymentsController.getPaymentStats);
router.get('/admin/chart', authenticate, paymentsController.getPaymentChartData);

export default router;