import crypto from "crypto";
import { env } from "@/config/configurations";
import { atIstClock, endOfIstDay } from "./funnelSchedule";
import { discountedWholeRupeesPaise } from "./nurtureDiscount";
import type { BillingInterval } from "@/services/Payments/billingInterval";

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
    /** Percent off the monthly plan, or 0 for the no-offer stage. */
    discountPercent: number;
}

/**
 * The sequence, oldest first (Fix Pack, 3 Nov):
 *
 *   stage1  A1  45 min after sign-up             no offer
 *   stage2  A2  next day, 19:00                   10% off, ends midnight
 *   stage3  A3  the day after A2 went, 11:00      20% off, ends midnight
 */
export function nurtureStages(): NurtureStage[] {
    return [
        { key: 'stage1', discountPercent: 0 },
        { key: 'stage2', discountPercent: env.funnelNurtureStage2DiscountPercent },
        { key: 'stage3', discountPercent: env.funnelNurtureStage3DiscountPercent }
    ];
}

/**
 * When a stage comes due. A3 is timed from when A2 actually went out, so a late
 * A2 cannot be followed by an A3 the same day.
 */
export function stageDueAt(key: NurtureStageKey, registeredAt: Date, lastSentAt?: Date | null): Date {
    if (key === 'stage1') return new Date(registeredAt.getTime() + env.funnelNurtureStage1Minutes * 60 * 1000);
    if (key === 'stage2') return atIstClock(registeredAt, 1, env.funnelNurtureStage2At);
    return atIstClock(lastSentAt ? new Date(lastSentAt) : registeredAt, 1, env.funnelNurtureStage3At);
}

/**
 * The single stage to send now, or null.
 *
 * Strictly in order — A3's "last note from us" must never arrive before the
 * two it follows — and one per run, so a lead picked up late (an outage, the
 * feature switched on afterwards) gets the sequence over the following days
 * rather than in one burst. funnelSequenceMinGapHours is the floor between two
 * messages either way.
 */
export function dueStage(
    registeredAt: Date,
    alreadySent: string[],
    now: Date = new Date(),
    lastSentAt?: Date | null
): NurtureStage | null {
    const sent = new Set(alreadySent || []);
    for (const stage of nurtureStages()) {
        if (sent.has(stage.key)) continue;
        if (now < stageDueAt(stage.key, registeredAt, lastSentAt)) return null;
        if (lastSentAt && now.getTime() - new Date(lastSentAt).getTime() < env.funnelSequenceMinGapHours * 60 * 60 * 1000) {
            return null;
        }
        return stage;
    }
    return null;
}

/**
 * When an offer sent now stops working, matching what the message promises:
 * the Fix Pack copy says "by tonight" (midnight IST); the older templates still
 * in use until those are approved say "valid the next 24 hours".
 */
export function offerExpiresAt(now: Date = new Date(), copy: 'pack' | 'legacy' = 'pack'): Date {
    return copy === 'pack' ? endOfIstDay(now) : new Date(now.getTime() + LEGACY_OFFER_HOURS * 60 * 60 * 1000);
}

const LEGACY_OFFER_HOURS = 24;

/**
 * "₹900" / "₹89" — the recurring price after the discount, rounded exactly the
 * way checkout rounds it (weekly: down to a whole rupee), so the number in the
 * message is the number she is charged.
 */
export function discountedPriceLabel(recurringPaise: number, percent: number, interval: BillingInterval = 'monthly'): string {
    const paise = interval === 'weekly'
        ? discountedWholeRupeesPaise(recurringPaise, percent)
        : Math.max(0, Math.round(recurringPaise * (100 - percent) / 100));
    return `₹${(paise / 100).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
}

/** @deprecated monthly-only name; use discountedPriceLabel. */
export const discountedMonthlyLabel = (recurringPaise: number, percent: number): string =>
    discountedPriceLabel(recurringPaise, percent, 'monthly');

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

/**
 * The template a stage sends, and which copy it is.
 *
 * 'pack' is the Fix Pack's copy (A1–A3), with its own variables. 'legacy' is
 * the earlier approved template, still used for any stage whose new template
 * has not been approved yet, so the sequence never goes silent in between.
 */
export function templateForStage(
    key: NurtureStageKey,
    interval: BillingInterval = 'monthly'
): { name: string; copy: 'pack' | 'legacy' } | null {
    // A2/A3 quote the price "a month". A weekly funnel uses its own weekly
    // versions, or else the price-free legacy template — never the monthly one.
    const weekly = interval === 'weekly';
    const pack = key === 'stage1' ? env.msg91WaFunnelA1Template
        : key === 'stage2' ? (weekly ? env.msg91WaFunnelA2WeeklyTemplate : env.msg91WaFunnelA2Template)
            : (weekly ? env.msg91WaFunnelA3WeeklyTemplate : env.msg91WaFunnelA3Template);
    if (pack) return { name: pack, copy: 'pack' };
    const legacy = legacyTemplateForStage(key);
    return legacy ? { name: legacy, copy: 'legacy' } : null;
}

/** The earlier approved template for a stage (the win-back sequence falls back to these too). */
export function legacyTemplateForStage(key: NurtureStageKey): string | undefined {
    if (key === 'stage1') return env.msg91WaFunnelNurture1Template;
    if (key === 'stage2') return env.msg91WaFunnelNurture2Template;
    return env.msg91WaFunnelNurture3Template;
}

/**
 * Body variables for the Fix Pack copy:
 *   A1           [name, plan link]
 *   offer stages [name, discounted recurring price, offer link]
 */
export function packBodyValues(
    stage: NurtureStage, name: string, link: string,
    recurringPaise?: number | null, interval: BillingInterval = 'monthly'
): string[] | null {
    if (stage.discountPercent <= 0) return [name, link];
    if (!recurringPaise || recurringPaise <= 0) return null;
    return [name, discountedPriceLabel(recurringPaise, stage.discountPercent, interval), link];
}

/**
 * Body variables for a LEGACY template, or null when the stage cannot be sent.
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
