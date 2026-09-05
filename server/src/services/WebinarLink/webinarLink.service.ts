import crypto from "crypto";
import { env } from "@/config/configurations";
import logger from "@/utils/logger";
import ShortLink from "@/models/ShortLink/shortLink.model";

/**
 * Per-recipient expiring webinar links, minted and enforced entirely in-house.
 *
 * Each recipient gets their OWN unguessable token pointing at GET /r/:token on
 * this app, which counts the clicks and refuses once the budget or the deadline
 * is gone (see linkRedirect.controller). A forwarded link dies after a few
 * clicks instead of working forever, and because each row carries the phone it
 * was minted for, a leak is attributable.
 *
 * Chosen over short.io because link expiry there is a paid-tier feature, and
 * because short.io counts robot clicks against the limit — with a budget of 3, a
 * single link scanner would eat a third of it. Owning the redirect lets us
 * ignore non-browser requests entirely.
 *
 * FAIL-OPEN, always. Every failure path resolves to "no token for this
 * recipient", and the caller then sends the original link. Missing an expiry
 * guard is much better than a student missing a webinar.
 */

/** Bytes of entropy per token. 6 bytes -> 8 base64url chars, ~281 trillion values. */
const TOKEN_BYTES = 6;

/** Retries if a generated token happens to collide with an existing row. */
const TOKEN_COLLISION_RETRIES = 3;

export interface WebinarLinkResult {
    /** Full URL to put in the message, e.g. https://app.pregnancy101.in/r/AbC123_x */
    url: string;
    /** Token alone — the {{1}} value for a WhatsApp URL button. */
    token: string;
}

/** Whether link expiry is switched on AND has what it needs to build a URL. */
export function isLinkExpiryConfigured(): boolean {
    return Boolean(env.linkExpiryEnabled && env.linkBaseUrl);
}

/**
 * Digits-only key, so a lookup can't miss because of formatting differences.
 *
 * Mirrors normalizeMobile() in sendMsg91Otp.service — a bare 10-digit Indian
 * number gets the 91 prefix. Without that, the same student stored as
 * "7047718419" in one place and "917047718419" in another would key to two
 * different rows and quietly get TWO tokens, i.e. double the click budget.
 */
function normalizePhone(phone: string): string {
    const digits = (phone || "").replace(/\D/g, "");
    return digits.length === 10 ? `91${digits}` : digits;
}

/** URL-safe, unguessable. base64url yields only [A-Za-z0-9_-], safe in a path. */
function generateToken(): string {
    return crypto.randomBytes(TOKEN_BYTES).toString("base64url");
}

/** The public URL a token is reachable at. */
export function urlForToken(token: string): string {
    return `${env.linkBaseUrl}/r/${token}`;
}

/**
 * Expiring links for one webinar URL, one per recipient.
 *
 * Reuses a token the recipient was given for this URL within the last
 * linkReuseHours, rather than minting a second one. Note this ignores
 * `click_count` on purpose — inside that window a recipient who has spent all 3
 * clicks gets the same exhausted token back, because the delivery paths send the
 * same link at 30 and 15 minutes before a session, again after a worker restart,
 * and again if one phone in the cohort fails. Minting fresh on each would hand
 * out 3 more clicks every time and defeat the limit.
 *
 * The window is deliberately about one class long, NOT the link's 48h lifetime:
 * one webinar_link is shared by 14 schedules, so reusing for the full lifetime
 * gave a student a single budget across every session in two days.
 *
 * @returns a map keyed by the phone strings exactly as passed in. A phone is
 *          ABSENT whenever minting did not work for it; the caller must then
 *          send the original link for that recipient.
 */
export async function mintForRecipients(
    phoneNumbers: string[],
    originalURL: string
): Promise<Map<string, WebinarLinkResult>> {
    const results = new Map<string, WebinarLinkResult>();

    if (!isLinkExpiryConfigured() || !originalURL) {
        return results;
    }

    try {
        // Collapse duplicate numbers to one link. The batch-reminder path does not
        // dedup its roster by phone, so the same number can appear twice.
        const byNormalized = new Map<string, string[]>();
        for (const phone of phoneNumbers) {
            const key = normalizePhone(phone);
            if (!key) continue;
            const group = byNormalized.get(key);
            if (group) group.push(phone);
            else byNormalized.set(key, [phone]);
        }
        if (byNormalized.size === 0) return results;

        const record = (normalized: string, token: string) => {
            const result = { url: urlForToken(token), token };
            for (const original of byNormalized.get(normalized) || []) {
                results.set(original, result);
            }
        };

        // 1. Reuse a token this recipient was given RECENTLY for this webinar.
        //
        // Bounded by linkReuseHours, not by the link's 48h lifetime. The same
        // webinar_link is shared by 14 schedules — every time slot for a weekday
        // pair — so reusing for the full lifetime handed a student one 3-click
        // budget across every session in two days. Bounding it to roughly one
        // class means the 30- and 15-minute reminders still share a budget while
        // the next session mints a fresh token.
        const reuseSince = new Date(Date.now() - env.linkReuseHours * 60 * 60 * 1000);
        const existing = await ShortLink.find({
            phone: { $in: [...byNormalized.keys()] },
            original_url: originalURL,
            expires_at: { $gt: new Date() },
            createdAt: { $gt: reuseSince }
        })
            .sort({ createdAt: -1 })
            .lean();

        for (const row of existing as any[]) {
            // Sorted newest-first, so the first row wins and later ones are skipped.
            if (results.has(row.phone)) continue;
            record(row.phone, row.token);
        }
        if (existing.length > 0) {
            logger.info(`Webinar links: reused ${existing.length} token(s) minted within the last ${env.linkReuseHours}h`);
        }

        // 2. Mint for whoever is left.
        const pending = [...byNormalized.keys()].filter(
            (normalized) => !(byNormalized.get(normalized) || []).some((p) => results.has(p))
        );
        if (pending.length === 0) return results;

        const expiresAt = new Date(Date.now() + env.linkTtlHours * 60 * 60 * 1000);
        const minted = new Map<string, string>();

        for (let attempt = 0; attempt <= TOKEN_COLLISION_RETRIES; attempt++) {
            const outstanding = pending.filter((p) => !minted.has(p));
            if (outstanding.length === 0) break;

            const rows = outstanding.map((phone) => ({
                token: generateToken(),
                phone,
                original_url: originalURL,
                click_count: 0,
                max_clicks: env.linkMaxClicks,
                expires_at: expiresAt
            }));

            try {
                // Unordered so one duplicate-key collision doesn't abandon the rest;
                // whatever failed is retried with a fresh token on the next pass.
                await ShortLink.insertMany(rows, { ordered: false });
                for (const row of rows) minted.set(row.phone, row.token);
                break;
            } catch (error: any) {
                // A BulkWriteError still inserted everything that didn't collide.
                const failedIndexes = new Set<number>(
                    (error?.writeErrors || []).map((e: any) => e?.index ?? e?.err?.index)
                );
                rows.forEach((row, index) => {
                    if (!failedIndexes.has(index)) minted.set(row.phone, row.token);
                });

                if (failedIndexes.size === 0) {
                    // Not a partial-collision failure — the whole write is lost.
                    logger.error(`Webinar link mint failed: ${error?.message || error}`);
                    break;
                }
                logger.warn(`Webinar link mint: ${failedIndexes.size} token collision(s), retrying`);
            }
        }

        for (const [phone, token] of minted) {
            record(phone, token);
        }

        const missed = pending.length - minted.size;
        if (missed > 0) {
            logger.warn(`Webinar link mint: ${missed} recipient(s) got no link — they receive the original webinar link`);
        }
        if (minted.size > 0) {
            logger.info(`Webinar links minted: ${minted.size} (limit ${env.linkMaxClicks} clicks / ${env.linkTtlHours}h) for ${originalURL}`);
        }

        return results;
    } catch (error: any) {
        // Belt and braces: link minting must never break a send.
        logger.error(`Webinar link mint: unexpected error, falling back to the original link: ${error?.message || error}`);
        return results;
    }
}

export default mintForRecipients;
