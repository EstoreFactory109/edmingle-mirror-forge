import 'dotenv/config'
import express from "express";
import cors from "cors"
import cookieParser from "cookie-parser"
import dbConnect from "@/config/dbConnect";


import adminRoutes from "@/routes/admin/admin.routes"

const app = express();

app.use(cors());
app.use(cookieParser());
app.use(express.json({limit:"16kb"}));
app.use(express.urlencoded({extended:true,limit:"16kb"}));


app.use("/api/admin",adminRoutes);


dbConnect();


export default app;