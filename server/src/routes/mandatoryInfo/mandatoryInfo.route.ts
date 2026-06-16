import { Router } from "express";
import mandatoryInfoController from "@/controller/mandatoryInfo.controller";
import authenticate from "@/middleware/auth/auth.middleware";

const router = Router();

// Route to update mandatory info (phone and pregnancy stage).
// Requires authentication: the user already holds a session token at this point
// (Google signup sets the accessToken cookie; the OTP flow sends a Bearer token).
// The target account is derived from the token, NOT a caller-supplied email, so
// nobody can overwrite another user's profile/phone by guessing their email.
router.post("/update", authenticate, mandatoryInfoController.updateMandatoryInfo);

export default router;
