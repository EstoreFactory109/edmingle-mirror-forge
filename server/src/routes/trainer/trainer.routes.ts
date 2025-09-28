import express from "express";
import trainerController from "@/controller/trainer.controller";
import authenticate from "@/middleware/auth/auth.middleware";
import nextTokenMiddlewareForTrainer from "@/middleware/NextToken/nextTokenForTrainer.middleware";


const router = express.Router();

router.post("/login-trainer",trainerController.loginUser);

router.post("/create-trainer", authenticate,trainerController.createUser);

router.get("/logout-trainer", authenticate,trainerController.logoutUser);

router.get("/get-all-trainers", authenticate, nextTokenMiddlewareForTrainer, trainerController.getAllTrainers);

export default router ;