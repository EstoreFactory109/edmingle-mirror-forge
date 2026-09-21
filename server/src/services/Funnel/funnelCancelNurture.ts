import { env } from "@/config/configurations";
import type { NurtureStage } from "@/services/Funnel/funnelNurture";

/**
 * Pure helpers for the win-back sequence.
 *
 * Who this is for: someone who finished the quiz, authorised the UPI mandate and
 * paid the ₹99 upfront, then cancelled BEFORE the first ₹1000 recurring debit.
 * She is a different person from the lead who never paid at all, and the
 * distinction matters — she has seen the product and decided against continuing,
 * so the sequence is timed from that decision rather than from her signup.
 *
 *   +24h  10% off, live for 24 hours
 *   +48h  20% off, live for 24 hours, then we stop
 *
 * DELIBERATELY REUSES nurture templates 2 and 3 rather than adding two more.
 * Their copy ("still thinking it over", "last one from us") reads correctly for
 * a canceller, and every new template costs a Meta review cycle. The body
 * variables are identical, so `bodyValuesForStage` is shared verbatim — only the
 * clock and the dedup list differ.
 *
 * There is no equivalent of stage 1 here. Stage 1 sends the demo video to
 * someone who has not seen the product; she has.
 */

export type CancelStageKey = 'cancel_stage2' | 'cancel_stage3';

export interface CancelStage {
    key: CancelStageKey;
    /**
     * The approved template and body shape this stage borrows. Keeping this
     * explicit means the reuse is visible at every call site rather than being
     * inferred from a string that happens to match.
     */
    reuses: 'stage2' | 'stage3';
    /** Hours after the CANCELLATION at which this stage becomes due. */
    dueAfterHours: number;
    discountPercent: number;
    discountHours: number;
}

/** Newest first: the furthest-along stage she qualifies for wins. */
export function cancelStages(): CancelStage[] {
    return [
        {
            key: 'cancel_stage3',
            reuses: 'stage3',
            dueAfterHours: env.funnelCancelNurtureStage3Hours,
            // Same offer as the pre-purchase sequence on purpose: two different
            // discounts for the same course, reachable by two different routes,
            // is a support problem waiting to happen.
            discountPercent: env.funnelNurtureStage3DiscountPercent,
            discountHours: env.funnelNurtureStage3DiscountHours
        },
        {
            key: 'cancel_stage2',
            reuses: 'stage2',
            dueAfterHours: env.funnelCancelNurtureStage2Hours,
            discountPercent: env.funnelNurtureStage2DiscountPercent,
            discountHours: env.funnelNurtureStage2DiscountHours
        }
    ];
}

/**
 * The single stage to send now, or null.
 *
 * Same two-clock rule as the pre-purchase sequence, for the same reason: the
 * stage threshold alone is not enough, because a cancellation picked up late
 * (an outage, the feature switched on afterwards) is already past every
 * threshold and would fire both messages minutes apart.
 *
 *   1. THE CANCELLATION — the stage's own +24h / +48h threshold.
 *   2. THE LAST MESSAGE — at least funnelNurtureMinGapHours since whatever we
 *      last sent her, counting the pre-purchase sequence too. She does not
 *      experience these as two systems, and "10% off" arriving an hour after a
 *      different follow-up reads as a malfunction either way.
 *
 * Ordered, so stage 3's "last one from us" can never arrive first.
 */
export function dueCancelStage(
    cancelledAt: Date,
    alreadySent: string[],
    now: Date = new Date(),
    lastSentAt?: Date | null
): CancelStage | null {
    const hoursSince = (now.getTime() - cancelledAt.getTime()) / (1000 * 60 * 60);
    const sent = new Set(alreadySent || []);

    // Oldest-first, so the earliest unsent stage goes out before later ones.
    const inOrder = [...cancelStages()].reverse();
    for (const stage of inOrder) {
        if (sent.has(stage.key)) continue;
        if (hoursSince < stage.dueAfterHours) return null; // nothing later can be due either

        if (lastSentAt) {
            const hoursSinceLast = (now.getTime() - new Date(lastSentAt).getTime()) / (1000 * 60 * 60);
            if (hoursSinceLast < env.funnelNurtureMinGapHours) return null;
        }
        return stage;
    }
    return null;
}

/**
 * Adapts a cancel stage to the shape `bodyValuesForStage` and
 * `templateForStage` expect.
 *
 * The borrowed identity is confined to this one function, so the rest of the
 * win-back path deals only in 'cancel_stage2' / 'cancel_stage3' and cannot
 * accidentally write a borrowed key into the dedup list.
 */
export function asTemplateStage(stage: CancelStage): NurtureStage {
    return {
        key: stage.reuses,
        dueAfterHours: stage.dueAfterHours,
        discountPercent: stage.discountPercent,
        discountHours: stage.discountHours
    };
}

export default cancelStages;
