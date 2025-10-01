import { Router } from "express";
import GoogleAuthController from "@/controller/googleAuth.controller";

const router = Router();

router.post("/signup", GoogleAuthController.signupWithGoogle);
router.post("/login", GoogleAuthController.loginWithGoogle);

export default router;