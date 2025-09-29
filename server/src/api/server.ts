import 'dotenv/config'
import express from "express";
import cors from "cors"
import cookieParser from "cookie-parser"
import dbConnect from "@/config/dbConnect";


import adminRoutes from "@/routes/admin/admin.routes"
import batchRoutes from "@/routes/batch/batch.routes"
import categoryRoutes from "@/routes/category/category.routes"
import courseRoutes from "@/routes/course/course.routes"
import curriculumRoutes from "@/routes/curriculum/curriculum.routes"
import studentRoutes from "@/routes/student/student.routes"
import trainerRoutes from "@/routes/trainer/trainer.routes"
import commonRoutes from "@/routes/common/common.routes"

const app = express();

app.use(cors({
  origin: process.env.CLIENT_BASE_URI || "http://localhost:8081",
  credentials: true
}));
app.use(cookieParser() as any);
app.use(express.json({limit:"16kb"}));
app.use(express.urlencoded({extended:true,limit:"16kb"}));


app.use("/api/admin",adminRoutes);
app.use("/api/batch",batchRoutes);
app.use("/api/category",categoryRoutes);
app.use("/api/course",courseRoutes);
app.use("/api/curriculum",curriculumRoutes);
app.use("/api/student",studentRoutes);
app.use("/api/trainer",trainerRoutes);
app.use("/api/common",commonRoutes);

dbConnect();


export default app;