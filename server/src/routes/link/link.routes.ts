import express from "express";
import { redirectLink } from "@/controller/linkRedirect.controller";

/**
 * Public expiring-link redirect. NO auth middleware, deliberately: this is
 * opened from a WhatsApp message on a phone with no session. Security is the
 * unguessable token (crypto.randomBytes), not authentication.
 *
 * MOUNTING MATTERS: in api/server.ts this must be registered ABOVE
 * `app.use("/", staticRoutes)`, whose `router.get("*")` swallows every unmatched
 * GET and serves index.html. Mounted below it this route never runs — and
 * because the SPA answers 200 with HTML, it would look like it works.
 */
const router = express.Router();

router.get("/:token", redirectLink);

export default router;
