import { Router, Request, Response } from "express";
import { privacyHtml, termsHtml } from "@/services/Legal/legalPages";

/**
 * Server-rendered legal pages.
 *
 * These exist as real HTML, not SPA routes, for one reason: Google fetches the
 * privacy policy URL during OAuth verification and does not reliably execute
 * JavaScript. A client-rendered page returns `<div id="root"></div>` to that
 * fetch, which reads as "this URL has no privacy policy" and fails the review —
 * exactly what happened on the first attempt.
 *
 * MUST be mounted above staticRoutes, whose "*" handler would otherwise swallow
 * these paths and serve the SPA shell instead.
 */
const router = Router();

const send = (res: Response, html: string) => {
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    // Short cache: these change rarely, but a stale policy is a compliance
    // problem rather than a cosmetic one.
    res.setHeader("Cache-Control", "public, max-age=300");
    return res.status(200).send(html);
};

router.get("/privacy", (_req: Request, res: Response) => send(res, privacyHtml()));
router.get("/terms", (_req: Request, res: Response) => send(res, termsHtml()));

// Aliases people and crawlers commonly try.
router.get("/privacy-policy", (_req: Request, res: Response) => res.redirect(301, "/privacy"));
router.get("/terms-of-service", (_req: Request, res: Response) => res.redirect(301, "/terms"));

export default router;
