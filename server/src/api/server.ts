import 'dotenv/config'
import express, { Request, Response, NextFunction } from "express";
import cors from "cors"
import logger from "@/utils/logger"
import cookieParser from "cookie-parser"
import dbConnect from "@/config/dbConnect";
import path from "path";

import adminRoutes from "@/routes/admin/admin.routes"
import batchRoutes from "@/routes/batch/batch.routes"
import categoryRoutes from "@/routes/category/category.routes"
import courseRoutes from "@/routes/course/course.routes"
import curriculumRoutes from "@/routes/curriculum/curriculum.routes"
import studentRoutes from "@/routes/student/student.routes"
import trainerRoutes from "@/routes/trainer/trainer.routes"
import trainerCoursesRoutes from "@/routes/trainer/trainer-courses.routes"
import trainerBatchesRoutes from "@/routes/trainer/trainer-batches.routes"
import commonRoutes from "@/routes/common/common.routes"
import staticRoutes from "@/routes/static/static.routes"
import googleRoutes from "@/routes/google/google.route"
import mandatoryInfoRoutes from "@/routes/mandatoryInfo/mandatoryInfo.route"
import paymentsRoutes from "@/routes/payments/payments.routes"
import enrollmentRoutes from "@/routes/enrollment/enrollment.routes"
import dashboardRoutes from "@/routes/dashboard/dashboard.routes"
import recordingRoutes from "@/routes/recording/recording.routes"
import extraClassRoutes from "@/routes/extraClass/extraClass.routes"
import aiRoutes from "@/routes/ai/ai.routes"
import adminAiRoutes from "@/routes/ai/adminAi.routes"
import whatsappWebhookRoutes from "@/routes/whatsapp/whatsappWebhook.routes"
import msg91InboundRoutes from "@/routes/msg91/msg91Inbound.routes"
import whatsappLogRoutes from "@/routes/whatsappLog/whatsappLog.routes"
import automationControlRoutes from "@/routes/automationControl/automationControl.routes"
import linkRoutes from "@/routes/link/link.routes"
import funnelRoutes from "@/routes/funnel/funnel.routes"
import gmailRoutes from "@/routes/gmail/gmail.routes"
import legalRoutes from "@/routes/legal/legal.routes"
import advertisementPageRoutes from "@/routes/advertisementPage/advertisementPage.routes"

const app = express();


// CORS not needed since frontend is served statically from same server

// Configure CORS

app.use(cors({
  origin: process.env.CLIENT_BASE_URI || "http://localhost:8080",
  credentials: true
})); 



// Content Security Policy. Set on normal responses AND on the 404 handler below,
// so keep it in one place: two divergent copies produce a header that works on
// 200s and silently fails on 404s.
//
// script-src uses https://*.clarity.ms, not https://www.clarity.ms. The tag we
// inject loads from www.clarity.ms, but it then pulls the actual session-replay
// runtime from scripts.clarity.ms — a different subdomain. Allowing only the
// first let the tag install while every recording was blocked, which looks
// exactly like Clarity being configured correctly and collecting nothing.
const CSP_HEADER = "default-src 'self'; connect-src 'self' http://localhost:* https://localhost:* https://app.pregnancy101.in https://accounts.google.com https://alrtbnysrhbxyhznuils.supabase.co https://api.razorpay.com https://checkout.razorpay.com https://lumberjack.razorpay.com https://*.clarity.ms https://c.bing.com https://connect.facebook.net https://www.facebook.com https://graph.facebook.com https://www.googletagmanager.com https://www.google-analytics.com https://analytics.google.com https://www.google.com https://www.googleadservices.com https://googleadservices.com https://googleads.g.doubleclick.net https://stats.g.doubleclick.net; script-src 'self' 'unsafe-inline' 'unsafe-eval' https://cdn.gpteng.co https://accounts.google.com https://checkout.razorpay.com https://*.clarity.ms https://connect.facebook.net https://www.facebook.com https://www.googletagmanager.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://accounts.google.com; font-src 'self' data: https://fonts.gstatic.com https://fonts.googleapis.com https:; img-src 'self' data: blob: https: http:; frame-src 'self' https://accounts.google.com https://api.razorpay.com https://www.youtube.com https://youtube.com https://youtu.be https://player.vimeo.com https://vimeo.com https://www.googletagmanager.com;";

app.use((req, res, next) => {
  res.setHeader('Content-Security-Policy', CSP_HEADER);
  next();
});

const repoRoot = process.cwd();
const clientDistPath = path.join(repoRoot, "client", "dist");
app.use(express.static(clientDistPath));

app.use(cookieParser() as any);

// The Razorpay webhook signature is an HMAC over the EXACT bytes Razorpay sent,
// so this route needs the untouched body. It MUST be registered before the
// global express.json() below, which would otherwise consume the stream first.
// Route-scoped, so nothing else is affected. type "*/*" because pinning the
// content type turns a header variation into an empty body and a mystery 400.
app.use("/api/payments/razorpay/webhook", express.raw({ type: "*/*", limit: "2mb" }));

// Increased limits to support file uploads and large form data.
// The verify callback stashes the raw body on req so /api/whatsapp/webhook can
// HMAC-verify Meta's X-Hub-Signature-256 against APP_SECRET.
app.use(express.json({
    limit: "50mb",
    verify: (req: any, _res, buf) => { req.rawBody = buf; }
}));
app.use(express.urlencoded({extended:true,limit:"50mb"}));


// API routes must come before static routes to avoid conflicts
app.use("/api/admin",adminRoutes);
app.use("/api/batch",batchRoutes);
app.use("/api/category",categoryRoutes);
app.use("/api/course",courseRoutes);
app.use("/api/curriculum",curriculumRoutes);
app.use("/api/student",studentRoutes);
app.use("/api/trainer",trainerRoutes);
app.use("/api/trainer/courses",trainerCoursesRoutes);
app.use("/api/trainer/batches",trainerBatchesRoutes);
app.use("/api/common",commonRoutes);
app.use("/api/google",googleRoutes);
app.use("/api/mandatory-info",mandatoryInfoRoutes);
app.use("/api/payments",paymentsRoutes);
app.use("/api/enrollment",enrollmentRoutes);
app.use("/api/dashboard",dashboardRoutes);
app.use("/api/recording",recordingRoutes);
app.use("/api/extra-class",extraClassRoutes);
app.use("/api/ai",aiRoutes);
app.use("/api/ai",adminAiRoutes);
app.use("/api/whatsapp",whatsappWebhookRoutes);
// Replies to our WhatsApps via MSG91 (STOP / START). Token-gated; see the route.
app.use("/api/msg91",msg91InboundRoutes);
app.use("/api/whatsapp-logs",whatsappLogRoutes);
app.use("/api/automation-control",automationControlRoutes);
// Marketing funnels. The public page itself is served by the SPA at /f/:slug —
// staticRoutes' "*" already handles that correctly — so only the JSON API lives
// here, under /api, safely above staticRoutes.
app.use("/api/funnel",funnelRoutes);
app.use("/api/advertisement-pages", advertisementPageRoutes);
// Inbound leads from a connected Gmail mailbox. /push is Google's Pub/Sub
// endpoint and authenticates by signed token rather than by session — see the
// controller; it must stay under /api so staticRoutes' "*" cannot swallow it.
app.use("/api/gmail",gmailRoutes);
// Expiring webinar links: GET /r/:token, public, redirects to the real webinar.
// NOT under /api because the token goes in a WhatsApp button students tap — and
// it MUST stay above staticRoutes below, whose "*" handler would otherwise
// swallow it and serve index.html with a 200.
app.use("/r",linkRoutes);
// Privacy policy and terms, as SERVER-RENDERED html. Google fetches the privacy
// URL during OAuth verification and does not reliably run JavaScript, so a
// client-rendered route returns an empty shell and fails review. Must stay
// above staticRoutes, whose "*" would otherwise serve the SPA for these paths.
app.use("/",legalRoutes);
// Static routes (SPA) - must come after API routes
app.use("/",staticRoutes);

// Handle 404 with proper CSP
app.use((req, res) => {
  res.setHeader('Content-Security-Policy', CSP_HEADER);
  res.status(404).json({ error: 'Route not found' });
});

// Global error handler — must be registered last (after all routes and the 404
// handler). Without this, an unhandled error falls through to Express's default
// handler, which responds with an HTML error page. API clients then fail trying
// to JSON.parse the "<!DOCTYPE ..." body. Always respond with JSON instead.
app.use((err: any, _req: Request, res: Response, _next: NextFunction) => {
  const status = err?.status || err?.statusCode || 500;
  const message = status === 500 ? "Internal server error" : (err?.message || "Internal server error");
  logger.error(`Unhandled error: ${err?.stack || err?.message || err}`);
  if (res.headersSent) {
    return;
  }
  res.status(status).json({ status, message, error: err?.error || [] });
});

dbConnect();


export default app;
