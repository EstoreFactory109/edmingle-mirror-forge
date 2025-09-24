import express from "express";
import trainerController from "@/controller/trainer.controller";


const router = express.Router();

router.post("/login-trainer",trainerController.loginUser);

router.post("/create-trainer", trainerController.createUser);

router.post("/logout-trainer", trainerController.logoutUser);

export default router ;