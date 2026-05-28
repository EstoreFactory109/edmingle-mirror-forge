import 'dotenv/config'
import express from "express";
import cors from "cors"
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

const app = express();


// CORS not needed since frontend is served statically from same server

// Configure CORS

app.use(cors({
  origin: process.env.CLIENT_BASE_URI || "http://localhost:8080",
  credentials: true
})); 



// Set proper Content Security Policy
app.use((req, res, next) => {
  res.setHeader('Content-Security-Policy', "default-src 'self'; connect-src 'self' http://localhost:* https://localhost:* https://app.pregnancy101.in https://accounts.google.com https://alrtbnysrhbxyhznuils.supabase.co https://api.razorpay.com https://checkout.razorpay.com https://lumberjack.razorpay.com; script-src 'self' 'unsafe-inline' 'unsafe-eval' https://cdn.gpteng.co https://accounts.google.com https://checkout.razorpay.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://accounts.google.com; font-src 'self' data: https://fonts.gstatic.com https://fonts.googleapis.com https:; img-src 'self' data: blob: https: http:; frame-src 'self' https://accounts.google.com https://api.razorpay.com https://www.youtube.com https://youtube.com https://youtu.be https://player.vimeo.com https://vimeo.com;");
  next();
});

const repoRoot = process.cwd();
const clientDistPath = path.join(repoRoot, "client", "dist");
app.use(express.static(clientDistPath));

app.use(cookieParser() as any);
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
// Static routes (SPA) - must come after API routes
app.use("/",staticRoutes);

// Handle 404 with proper CSP
app.use((req, res) => {
  res.setHeader('Content-Security-Policy', "default-src 'self'; connect-src 'self' http://localhost:* https://localhost:* https://app.pregnancy101.in https://accounts.google.com https://alrtbnysrhbxyhznuils.supabase.co https://api.razorpay.com https://checkout.razorpay.com https://lumberjack.razorpay.com; script-src 'self' 'unsafe-inline' 'unsafe-eval' https://cdn.gpteng.co https://accounts.google.com https://checkout.razorpay.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://accounts.google.com; font-src 'self' data: https://fonts.gstatic.com https://fonts.googleapis.com https:; img-src 'self' data: blob: https: http:; frame-src 'self' https://accounts.google.com https://api.razorpay.com https://www.youtube.com https://youtube.com https://youtu.be https://player.vimeo.com https://vimeo.com;");
  res.status(404).json({ error: 'Route not found' });
});

dbConnect();


export default app;