import { Request, Response } from "express";
import { env } from "@/config/configurations";
import logger from "@/utils/logger";
import asyncHandler from "@/utils/asynchandler";
import ShortLink from "@/models/ShortLink/shortLink.model";

/**
 * GET /r/:token — the public end of the expiring webinar links.
 *
 * Public and unauthenticated by necessity: it is opened from a WhatsApp message
 * on a phone with no session. Security comes from the token being unguessable
 * (crypto.randomBytes), not from auth.
 *
 * This is the only redirect in the codebase, so a couple of things are worth
 * stating: never `next()` on a miss — that reaches the JSON 404 in api/server.ts
 * and shows a browser `{"error":"Route not found"}`. Every path here ends in a
 * redirect or an HTML page.
 */

/**
 * Requests that must NOT spend a click.
 *
 * WhatsApp, link scanners and preview fetchers all hit URLs before any human
 * does. With a budget of 3, one prefetch is a third of it. These still get
 * redirected — they just don't count.
 */
const NON_HUMAN_UA = /facebookexternalhit|whatsapp|bot\b|crawler|spider|preview|curl|wget|python-requests|headlesschrome|slackbot|telegrambot|bingpreview|facebot/i;

/**
 * Whether this looks like a person actually opening the link.
 *
 * Deliberately biased toward NOT counting: an uncounted click costs a little
 * leak protection, a wrongly counted one locks a paying student out of a class
 * starting in fifteen minutes.
 */
export function isHumanNavigation(userAgent: string | undefined, accept: string | undefined): boolean {
    const ua = userAgent || "";
    if (!ua) return false;                       // No UA at all — a script, not a browser.
    if (NON_HUMAN_UA.test(ua)) return false;
    // Real top-level navigations ask for HTML; asset and API fetchers do not.
    return (accept || "").toLowerCase().includes("text/html");
}

/**
 * Minimal built-in page, so a dead link needs no frontend route to exist.
 *
 * Returns `res` because the house TasyncHandler type is `Promise<Response>` and
 * Express types `res.redirect()` as void.
 */
function sendExpiredPage(res: Response): Response {
    if (env.linkExpiredUrl) {
        res.redirect(302, env.linkExpiredUrl);
        return res;
    }
    // Deliberately 200, not 410. This page is for a person, not a machine — no
    // caller inspects the status — and WhatsApp's in-app browser (plus some
    // mobile browsers) replace the body of a 4xx with their own generic error
    // screen, which reads as "404" and hides the real explanation. 200 renders
    // everywhere.
    return res
        .status(200)
        .type("html")
        .send(
            `<!doctype html><meta charset="utf-8">` +
            `<meta name="viewport" content="width=device-width,initial-scale=1">` +
            `<title>Link expired</title>` +
            `<div style="font:16px/1.6 system-ui,sans-serif;max-width:32rem;margin:20vh auto;padding:0 1.5rem;text-align:center">` +
            `<h1 style="font-size:1.25rem;margin:0 0 .75rem">This link has expired</h1>` +
            `<p style="margin:0;color:#555">Joining links are personal and stop working after a short time. ` +
            `Please use the most recent link sent to you on WhatsApp, or contact support.</p>` +
            `</div>`
        );
}

/**
 * Consume one click and redirect, or refuse.
 *
 * The budget check lives in the QUERY, not in application code. `click_count`
 * and `expires_at` are part of the filter, so the increment only happens for a
 * document that still qualifies — MongoDB matches and updates atomically. A
 * read-then-check-then-write would let three simultaneous taps all pass their
 * check before any of them incremented.
 */
export const redirectLink = asyncHandler(async (req: Request, res: Response): Promise<Response> => {
    const token = req.params.token;
    if (!token) return sendExpiredPage(res);

    const counted = isHumanNavigation(req.get("user-agent"), req.get("accept"));

    if (!counted) {
        // Still honour the link, just don't spend the budget on a machine.
        const link: any = await ShortLink.findOne({ token }).lean();
        if (!link || link.expires_at <= new Date() || link.click_count >= link.max_clicks) {
            return sendExpiredPage(res);
        }
        res.redirect(302, link.original_url);
        return res;
    }

    const link: any = await ShortLink.findOneAndUpdate(
        {
            token,
            expires_at: { $gt: new Date() },
            $expr: { $lt: ["$click_count", "$max_clicks"] }
        },
        {
            $inc: { click_count: 1 },
            $set: { last_clicked_at: new Date() }
        },
        { new: true }
    ).lean();

    if (!link) {
        // Unknown, expired, or exhausted — indistinguishable to the clicker on
        // purpose, so a token can't be probed for validity.
        return sendExpiredPage(res);
    }

    logger.info(`Webinar link ${token} used ${link.click_count}/${link.max_clicks} (phone ${link.phone})`);
    res.redirect(302, link.original_url);
    return res;
});

export default { redirectLink };
