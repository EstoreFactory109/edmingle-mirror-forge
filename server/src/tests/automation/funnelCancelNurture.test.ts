import { describe, it, expect, vi } from 'vitest';

/**
 * Win-back stage selection.
 *
 * Pure functions, so no database, clock or MSG91. The point of these is the
 * clock: this sequence is timed from the CANCELLATION, where the pre-purchase
 * one is timed from registration, and conflating the two is the easiest mistake
 * to make here.
 */

vi.mock('@/config/configurations', () => ({
    env: {
        funnelCancelNurtureStage2Hours: 24,
        funnelCancelNurtureStage3Hours: 48,
        funnelCancelNurtureIncludeHalted: true,
        funnelNurtureMinGapHours: 24,
        funnelNurtureStage2DiscountPercent: 10,
        funnelNurtureStage3DiscountPercent: 20,
        funnelNurtureStage2DiscountHours: 24,
        funnelNurtureStage3DiscountHours: 24,
        msg91WaFunnelNurture1Template: 'funnel_nurture_1',
        msg91WaFunnelNurture2Template: 'funnel_nurture_2',
        msg91WaFunnelNurture3Template: 'funnel_nurture_3',
        funnelPublicBaseUrl: 'https://app.pregnancy101.in',
        funnelNurtureSendFromHourIst: 9,
        funnelNurtureSendToHourIst: 21
    }
}));

import { asTemplateStage, cancelStages, dueCancelStage } from '@/services/Funnel/funnelCancelNurture';
import { bodyValuesForStage, templateForStage } from '@/services/Funnel/funnelNurture';

const HOURS = (n: number) => n * 60 * 60 * 1000;
const cancelledAgo = (hours: number) => new Date(Date.now() - HOURS(hours));

describe('stage selection', () => {
    it('sends nothing in the first 24 hours', () => {
        // She has just cancelled. Messaging her an hour later reads as nagging.
        expect(dueCancelStage(cancelledAgo(1), [])).toBeNull();
        expect(dueCancelStage(cancelledAgo(23), [])).toBeNull();
    });

    it('sends the 10% offer a day after cancelling', () => {
        expect(dueCancelStage(cancelledAgo(25), [])?.key).toBe('cancel_stage2');
    });

    it('sends the 20% offer the day after that', () => {
        expect(dueCancelStage(cancelledAgo(49), ['cancel_stage2'])?.key).toBe('cancel_stage3');
    });

    it('stops after both have gone', () => {
        expect(dueCancelStage(cancelledAgo(200), ['cancel_stage2', 'cancel_stage3'])).toBeNull();
    });

    it('never opens with the 20% message, even for a cancellation picked up late', () => {
        // Four days old and nothing sent — e.g. the feature was switched on
        // after she cancelled. Stage 3's copy is "last one from us", so it must
        // not be the first thing she ever receives.
        expect(dueCancelStage(cancelledAgo(96), [])?.key).toBe('cancel_stage2');
    });

    it('delivers one stage per run rather than both at once', () => {
        const overdue = cancelledAgo(96);
        expect(dueCancelStage(overdue, [])?.key).toBe('cancel_stage2');
        expect(dueCancelStage(overdue, ['cancel_stage2'])?.key).toBe('cancel_stage3');
    });

    it('holds the second stage until a full gap has passed', () => {
        const justSent = new Date(Date.now() - HOURS(0.5));
        expect(dueCancelStage(cancelledAgo(96), ['cancel_stage2'], new Date(), justSent)).toBeNull();
    });

    it('counts a PRE-PURCHASE message towards that gap too', () => {
        // The automation passes nurture_last_sent_at when no win-back message
        // has gone yet. She does not experience these as two systems, so a 10%
        // offer an hour after some other follow-up reads as a malfunction.
        const anHourAgo = new Date(Date.now() - HOURS(1));
        expect(dueCancelStage(cancelledAgo(96), [], new Date(), anHourAgo)).toBeNull();
    });

    it('releases the next stage once the gap has elapsed', () => {
        const aDayAgo = new Date(Date.now() - HOURS(25));
        expect(dueCancelStage(cancelledAgo(96), ['cancel_stage2'], new Date(), aDayAgo)?.key).toBe('cancel_stage3');
    });

    it('carries 10% then 20%', () => {
        const byKey = Object.fromEntries(cancelStages().map((s) => [s.key, s]));
        expect(byKey.cancel_stage2.discountPercent).toBe(10);
        expect(byKey.cancel_stage3.discountPercent).toBe(20);
    });
});

describe('template reuse', () => {
    const lead = { week: 30, main_concern: 'back_hip_pain', funnel_slug: 'prenatal-onwards-program' };

    it('borrows the two already-approved nurture templates', () => {
        const byKey = Object.fromEntries(cancelStages().map((s) => [s.key, s]));
        expect(templateForStage(asTemplateStage(byKey.cancel_stage2).key)).toBe('funnel_nurture_2');
        expect(templateForStage(asTemplateStage(byKey.cancel_stage3).key)).toBe('funnel_nurture_3');
    });

    it('fills the borrowed templates with the same body values they expect', () => {
        const byKey = Object.fromEntries(cancelStages().map((s) => [s.key, s]));
        expect(bodyValuesForStage(asTemplateStage(byKey.cancel_stage2), lead, 'Priya', 'https://l/2'))
            .toEqual(['Priya', '30', 'back and hip pain', 'https://l/2']);
        expect(bodyValuesForStage(asTemplateStage(byKey.cancel_stage3), lead, 'Priya', 'https://l/3'))
            .toEqual(['Priya', '30', 'https://l/3']);
    });

    it('keeps the borrowed key out of the dedup list', () => {
        // asTemplateStage exists so 'stage2' is used for the template lookup and
        // never written to cancel_nurture_sent — otherwise the two sequences
        // would start suppressing each other.
        const byKey = Object.fromEntries(cancelStages().map((s) => [s.key, s]));
        expect(byKey.cancel_stage2.key).toBe('cancel_stage2');
        expect(asTemplateStage(byKey.cancel_stage2).key).toBe('stage2');
    });
});
