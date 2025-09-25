import express from "express";
import trainerController from "@/controller/trainer.controller";
import authenticate from "@/middleware/auth/auth.middleware";


const router = express.Router();

router.post("/login-trainer",trainerController.loginUser);

router.post("/create-trainer", authenticate,trainerController.createUser);

router.get("/logout-trainer", authenticate,trainerController.logoutUser);

export default router ;