import crypto from "crypto";
import { env } from "@/config/configurations";

/**
 * Pure helpers for the funnel nurture sequence.
 *
 * Kept apart from the cron service so the decisions that are easy to get subtly
 * wrong — which stage is due, whether now is a civil hour to message someone,
 * how a concern id reads inside a sentence — are testable without a database,
 * a clock, or MSG91.
 */

export type NurtureStageKey = 'stage1' | 'stage2' | 'stage3';

export interface NurtureStage {
    key: NurtureStageKey;
    /** Hours after registration at which this stage becomes due. */
    dueAfterHours: number;
    /** Percent off the first-period amount, or 0 for the no-offer stage. */
    discountPercent: number;
    /** How long that offer stays live, matching what the copy promises. */
    discountHours: number;
}

/** Newest first: the furthest-along stage a lead qualifies for wins. */
export function nurtureStages(): NurtureStage[] {
    return [
        {
            key: 'stage3',
            dueAfterHours: env.funnelNurtureStage3Hours,
            discountPercent: env.funnelNurtureStage3DiscountPercent,
            discountHours: env.funnelNurtureStage3DiscountHours
        },
        {
            key: 'stage2',
            dueAfterHours: env.funnelNurtureStage2Hours,
            discountPercent: env.funnelNurtureStage2DiscountPercent,
            discountHours: env.funnelNurtureStage2DiscountHours
        },
        {
            key: 'stage1',
            dueAfterHours: env.funnelNurtureStage1Hours,
            discountPercent: 0,
            discountHours: 0
        }
    ];
}

/**
 * The single stage to send now, or null.
 *
 * Deliberately returns ONE stage per run even when a lead is overdue for
 * several — someone who registered three days ago and is only now being picked
 * up (a worker outage, or the feature being switched on) should receive the
 * sequence over the following days, not three messages in the same minute.
 *
 * Two clocks have to agree before a stage goes out:
 *
 *   1. REGISTRATION — the stage's own threshold (+1h / +24h / +48h). This is
 *      what the copy is written around.
 *   2. THE LAST MESSAGE — at least linkNurtureMinGapHours since whatever we
 *      last sent her. On its own, clock 1 is not enough: a lead picked up two
 *      days late is already past every threshold, so stage 2 would arrive
 *      minutes after stage 1 and read as a malfunction.
 *
 * Stages are also strictly ordered: stage 3's copy says "last one from us", so
 * it must never arrive before the two it refers back to.
 */
export function dueStage(
    registeredAt: Date,
    alreadySent: string[],
    now: Date = new Date(),
    lastSentAt?: Date | null
): NurtureStage | null {
    const hoursSince = (now.getTime() - registeredAt.getTime()) / (1000 * 60 * 60);
    const sent = new Set(alreadySent || []);

    // Oldest-first, so the earliest unsent stage goes out before later ones.
    const inOrder = [...nurtureStages()].reverse();
    for (const stage of inOrder) {
        if (sent.has(stage.key)) continue;
        if (hoursSince < stage.dueAfterHours) return null; // not due yet, and nothing later can be either

        if (lastSentAt) {
            const hoursSinceLast = (now.getTime() - new Date(lastSentAt).getTime()) / (1000 * 60 * 60);
            if (hoursSinceLast < env.funnelNurtureMinGapHours) return null;
        }
        return stage;
    }
    return null;
}

/**
 * Whether now is inside the hours we are willing to message someone.
 *
 * A stage coming due at 2am is normal — registrations happen at all hours — but
 * delivering it then is not. The message waits; it is never dropped.
 */
export function isWithinSendWindow(now: Date = new Date()): boolean {
    const istHour = Number(
        new Intl.DateTimeFormat('en-GB', {
            timeZone: 'Asia/Kolkata',
            hour: '2-digit',
            hour12: false
        }).format(now)
    );
    return istHour >= env.funnelNurtureSendFromHourIst && istHour < env.funnelNurtureSendToHourIst;
}

/**
 * How a concern id reads inside "...tell us the ___ module alone was worth
 * starting for."
 *
 * The quiz's own option labels do not survive that sentence: "Nothing specific,
 * I just want proper guidance" is a fine thing to click and an impossible thing
 * to put in front of the word "module". These are the same five concerns in
 * language that fits.
 */
const CONCERN_PHRASE: Record<string, string> = {
    back_hip_pain: 'back and hip pain',
    sleep: 'sleep',
    delivery_anxiety: 'delivery anxiety',
    weight_diet: 'weight and diet',
    general: 'week-by-week guidance'
};

/** Falls back to the catch-all phrasing rather than dropping the message. */
export function concernPhrase(concernId: string | undefined | null): string {
    if (!concernId) return CONCERN_PHRASE.general;
    return CONCERN_PHRASE[concernId] || CONCERN_PHRASE.general;
}

/** Unguessable, URL-safe. Same shape as the expiring webinar link tokens. */
export function generateDiscountToken(): string {
    return crypto.randomBytes(9).toString('base64url');
}

/**
 * The link a nurture message points at.
 *
 * Deliberately /f/<slug>/plan rather than /f/<slug>. She has already finished
 * the quiz — that is how we know her name, her week and her concern — so the
 * bare funnel URL would drop her back at question one, which flatly
 * contradicts "your plan's saved here" and buries the offer behind a form she
 * has already filled in. The /plan route rehydrates her saved answers and is
 * where the price and the CTA live.
 *
 * Note this cannot be done with `?screen=plan`: that deep link is DEV-only on
 * purpose, since in production it would also let anyone open `?screen=thanks`
 * and see a payment-received page without paying.
 *
 * The token is only an identifier — the percent and the deadline live on the
 * lead, so editing the URL cannot buy a better price.
 */
export function funnelLink(slug: string, discountToken?: string | null): string {
    const base = `${env.funnelPublicBaseUrl}/f/${encodeURIComponent(slug)}/plan`;
    return discountToken ? `${base}?d=${encodeURIComponent(discountToken)}` : base;
}

/** MSG91 template for a stage, or undefined when it has not been approved yet. */
export function templateForStage(key: NurtureStageKey): string | undefined {
    if (key === 'stage1') return env.msg91WaFunnelNurture1Template;
    if (key === 'stage2') return env.msg91WaFunnelNurture2Template;
    return env.msg91WaFunnelNurture3Template;
}

/**
 * Body variables for a stage, or null when the stage cannot be sent.
 *
 * Returning null rather than substituting a placeholder is deliberate: MSG91
 * rejects empty parameters outright, and a message reading "your week  plan"
 * is worse than one that never arrives.
 *
 * `videoLink` is only used by stage 1, and must be an EXPIRING link minted for
 * this recipient — never the funnel's raw demo_video_url. That field is
 * deliberately kept out of the public payload (see funnel.model.ts) precisely
 * so the webinar URL cannot be read off a page and forwarded; putting the raw
 * value in a WhatsApp body would hand it out just as freely.
 */
export function bodyValuesForStage(
    stage: NurtureStage,
    lead: { week?: number | null; main_concern?: string | null; funnel_slug?: string },
    name: string,
    link: string,
    videoLink?: string | null
): string[] | null {
    const week = lead.week;
    if (!week || week < 1) return null;

    if (stage.key === 'stage1') {
        // No expiring video link means no stage 1. Skipping costs one follow-up;
        // falling back to the raw URL would defeat the expiring-link design.
        if (!videoLink) return null;
        return [name, String(week), videoLink, link];
    }
    if (stage.key === 'stage2') {
        return [name, String(week), concernPhrase(lead.main_concern), link];
    }
    return [name, String(week), link];
}
