import { env } from "@/config/configurations";
import type { NurtureStage } from "@/services/Funnel/funnelNurture";
import type { BillingInterval } from "@/services/Payments/billingInterval";
import { atIstClock } from "./funnelSchedule";

/**
 * Pure helpers for the win-back sequence (Fix Pack sequence C).
 *
 * Who this is for: someone who finished the quiz, authorised the UPI mandate and
 * paid the ₹99 upfront, then cancelled BEFORE the first monthly debit. She has
 * seen the product and decided against continuing, so the sequence is timed
 * from that decision rather than from her signup.
 *
 *   C1  2 hours after the cancellation   10% off, until midnight
 *   C2  next day, 11 AM                  20% off, until midnight, then we stop
 *
 * C1 and C2 have their own templates (the Fix Pack's copy). Until those are
 * approved each stage falls back to the older nurture templates 2 and 3, whose
 * "still thinking it over" / "last one from us" copy also reads right for a
 * canceller — the keys stay 'cancel_stage2' / 'cancel_stage3' so the dedup
 * history of messages already sent carries over.
 */

export type CancelStageKey = 'cancel_stage2' | 'cancel_stage3';

export interface CancelStage {
    key: CancelStageKey;
    /** The older nurture template and body shape this stage falls back to. */
    reuses: 'stage2' | 'stage3';
    discountPercent: number;
}

/** Oldest first. Same offers as sequence A on purpose: one price per course and percent. */
export function cancelStages(): CancelStage[] {
    return [
        { key: 'cancel_stage2', reuses: 'stage2', discountPercent: env.funnelNurtureStage2DiscountPercent },
        { key: 'cancel_stage3', reuses: 'stage3', discountPercent: env.funnelNurtureStage3DiscountPercent }
    ];
}

/** C2 is timed from when C1 actually went, so a late C1 is never followed the same day. */
export function cancelStageDueAt(key: CancelStageKey, cancelledAt: Date, lastSentAt?: Date | null): Date {
    if (key === 'cancel_stage2') {
        return new Date(cancelledAt.getTime() + env.funnelCancelNurtureStage1Minutes * 60 * 1000);
    }
    return atIstClock(lastSentAt ? new Date(lastSentAt) : cancelledAt, 1, env.funnelCancelNurtureStage2At);
}

/**
 * The single stage to send now, or null. Ordered, one per run, and at least
 * funnelSequenceMinGapHours after whatever we last sent her — counting the
 * pre-purchase sequence too, since she does not experience these as two
 * systems.
 */
export function dueCancelStage(
    cancelledAt: Date,
    alreadySent: string[],
    now: Date = new Date(),
    lastSentAt?: Date | null
): CancelStage | null {
    const sent = new Set(alreadySent || []);
    for (const stage of cancelStages()) {
        if (sent.has(stage.key)) continue;
        if (now < cancelStageDueAt(stage.key, cancelledAt, sent.size ? lastSentAt : null)) return null;
        if (lastSentAt && now.getTime() - new Date(lastSentAt).getTime() < env.funnelSequenceMinGapHours * 60 * 60 * 1000) {
            return null;
        }
        return stage;
    }
    return null;
}

/** The Fix Pack template for a stage, if approved. */
export function packTemplateForCancelStage(key: CancelStageKey, interval: BillingInterval = 'monthly'): string | undefined {
    // C1/C2 quote the price "a month"; a weekly funnel uses its weekly versions
    // or, if those are not approved yet, the caller falls back to the
    // price-free legacy templates.
    if (interval === 'weekly') {
        return key === 'cancel_stage2' ? env.msg91WaFunnelC1WeeklyTemplate : env.msg91WaFunnelC2WeeklyTemplate;
    }
    return key === 'cancel_stage2' ? env.msg91WaFunnelC1Template : env.msg91WaFunnelC2Template;
}

/**
 * Adapts a cancel stage to the shape the shared nurture helpers expect, for the
 * legacy-template fallback and the pack body. Confined to this one function so
 * a borrowed key can never be written into the dedup list.
 */
export function asTemplateStage(stage: CancelStage): NurtureStage {
    return { key: stage.reuses, discountPercent: stage.discountPercent };
}

export default cancelStages;
