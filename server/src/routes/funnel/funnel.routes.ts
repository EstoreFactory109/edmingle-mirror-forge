import express from "express";
import funnelController from "@/controller/funnel.controller";
import authenticate from "@/middleware/auth/auth.middleware";
import optionalAuthenticate from "@/middleware/auth/optional-auth.middleware";
import requireRole from "@/middleware/auth/requireRole.middleware";
import { funnelRegisterLimiter } from "@/middleware/rateLimit/otp.rateLimit";

const router = express.Router();

const adminOnly = requireRole('admin');
const staffRead = requireRole('admin', 'trainer');

// ---------------------------------------------------------------------------
// Public — this IS the funnel
// ---------------------------------------------------------------------------
// optionalAuthenticate rather than nothing: the page is public, but a logged-in
// visitor gets greeted by name and told if they already bought, in the same
// round trip and without a second authenticated call.
router.get("/public-funnel/:key", optionalAuthenticate, funnelController.getPublicFunnel);
// Fire-and-forget counters. Deliberately unauthenticated and always 204, so it
// leaks nothing about which slugs exist.
router.post("/track-event/:key", funnelController.trackEvent);
// Free demo class from the exit-intent popup. Authenticated (the number comes
// from the session) and rate-limited, since every call costs a WhatsApp send.
router.post("/request-demo/:key", authenticate, funnelRegisterLimiter, funnelController.requestDemo);
// The visitor's own saved answers, so /f/:slug/plan renders their real plan.
router.get("/my-answers/:key", authenticate, funnelController.getMyAnswers);

// ---------------------------------------------------------------------------
// Admin
// ---------------------------------------------------------------------------
router.post("/generate-funnel", authenticate, adminOnly, funnelController.generateFunnel);
router.get("/all-funnels", authenticate, staffRead, funnelController.getAllFunnels);
router.get("/funnel-by-id/:id", authenticate, staffRead, funnelController.getFunnelById);
router.get("/preview-funnel/:id", authenticate, staffRead, funnelController.previewFunnel);
// Feeds the course picker on the funnels page. Searchable and projected, unlike
// /course/all-course which is paginated ten at a time with no search.
router.get("/course-options", authenticate, staffRead, funnelController.getCourseOptions);
router.put("/update-funnel/:id", authenticate, adminOnly, funnelController.updateFunnel);
// Re-reads the course into an existing funnel, keeping its link. The only way to
// correct a live page's batch times without minting a new slug.
router.post("/resync-funnel/:id", authenticate, adminOnly, funnelController.resyncFunnel);
// Archives rather than hard-deletes, so a slug already live in an ad can never
// be reclaimed by a different funnel.
router.delete("/delete-funnel/:id", authenticate, adminOnly, funnelController.deleteFunnel);
// Permanent removal, and the check the confirm dialog uses to decide whether to
// offer it. Only ever succeeds for a funnel nothing can point at: never
// published, no leads, no mandates.
router.get("/delete-check/:id", authenticate, adminOnly, funnelController.deleteCheck);
router.delete("/purge-funnel/:id", authenticate, adminOnly, funnelController.purgeFunnel);
router.post("/publish-funnel/:id", authenticate, adminOnly, funnelController.publishFunnel);
router.post("/unpublish-funnel/:id", authenticate, adminOnly, funnelController.unpublishFunnel);

export default router;
