import { Router } from "express";
import gmailController from "@/controller/gmail.controller";
import authenticate from "@/middleware/auth/auth.middleware";
import requireRole from "@/middleware/auth/requireRole.middleware";

const router = Router();
const adminOnly = requireRole('admin');

/**
 * POST /api/gmail/push — Google Pub/Sub.
 *
 * Deliberately NOT behind `authenticate`: the caller is Google, not a logged-in
 * user, and it proves itself with a signed OIDC token the controller verifies
 * against Google's keys. Adding `authenticate` here would reject every real
 * push. See the controller for why that verification is the whole security
 * story for this route.
 */
router.post("/push", gmailController.push);

// Everything else is operator surface and is admin-only.
router.get("/oauth/start", authenticate, adminOnly, gmailController.oauthStart);
// The callback is hit by Google's redirect in the admin's browser, which
// carries no bearer token — it is guarded by the one-time authorization code
// instead, which is unusable without our client secret.
router.get("/oauth/callback", gmailController.oauthCallback);

router.get("/status", authenticate, adminOnly, gmailController.status);
router.put("/connection/:email", authenticate, adminOnly, gmailController.updateConnection);
router.delete("/connection/:email", authenticate, adminOnly, gmailController.disconnect);

export default router;
