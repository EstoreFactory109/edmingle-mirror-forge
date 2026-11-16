import { describe, it, expect, vi } from 'vitest';

/**
 * Win-back stage selection.
 *
 * Pure functions, so no database, clock or MSG91. The point of these is the
 * clock: this sequence is timed from the CANCELLATION, where the pre-purchase
 * one is timed from registration, and conflating the two is the easiest mistake
 * to make here.
 */

const env = vi.hoisted(() => ({
    funnelCancelNurtureStage1Minutes: 120,
    funnelCancelNurtureStage2At: '11:00',
    funnelCancelNurtureIncludeHalted: true,
    funnelSequenceMinGapHours: 3,
    funnelNurtureStage2DiscountPercent: 10,
    funnelNurtureStage3DiscountPercent: 20,
    msg91WaFunnelNurture1Template: 'funnel_nurture_1',
    msg91WaFunnelNurture2Template: 'funnel_nurture_2',
    msg91WaFunnelNurture3Template: 'funnel_nurture_3',
    msg91WaFunnelA2Template: undefined as string | undefined,
    msg91WaFunnelC1Template: undefined as string | undefined,
    msg91WaFunnelC2Template: undefined as string | undefined,
    funnelPublicBaseUrl: 'https://app.pregnancy101.in',
    funnelNurtureSendFromHourIst: 9,
    funnelNurtureSendToHourIst: 20
}));
vi.mock('@/config/configurations', () => ({ env }));

import { asTemplateStage, cancelStages, dueCancelStage, packTemplateForCancelStage } from '@/services/Funnel/funnelCancelNurture';
import { bodyValuesForStage, legacyTemplateForStage } from '@/services/Funnel/funnelNurture';

const ist = (date: string, time: string) => new Date(`${date}T${time}:00+05:30`);
// Cancelled Tuesday 3 Nov, 14:00 IST.
const CANCELLED = ist('2026-11-03', '14:00');

describe('stage selection (C1 +2 h, C2 next day 11 AM)', () => {
    it('sends nothing in the first 2 hours', () => {
        expect(dueCancelStage(CANCELLED, [], ist('2026-11-03', '15:59'))).toBeNull();
    });

    it('sends the 10% offer 2 hours after cancelling', () => {
        expect(dueCancelStage(CANCELLED, [], ist('2026-11-03', '16:00'))?.key).toBe('cancel_stage2');
    });

    it('sends the 20% offer at 11 AM the day after C1 went', () => {
        const c1 = ist('2026-11-03', '16:00');
        expect(dueCancelStage(CANCELLED, ['cancel_stage2'], ist('2026-11-04', '10:59'), c1)).toBeNull();
        expect(dueCancelStage(CANCELLED, ['cancel_stage2'], ist('2026-11-04', '11:00'), c1)?.key).toBe('cancel_stage3');
    });

    it('a late-evening cancellation gets C1 next morning and C2 the day after', () => {
        // Cancelled at 19:30: C1 is due at 21:30, outside the window, so the
        // cron sends it at 9 AM; C2 then follows the day after, not 2 hours later.
        const late = ist('2026-11-03', '19:30');
        const c1 = ist('2026-11-04', '09:00');
        expect(dueCancelStage(late, ['cancel_stage2'], ist('2026-11-04', '11:00'), c1)).toBeNull();
        expect(dueCancelStage(late, ['cancel_stage2'], ist('2026-11-05', '11:00'), c1)?.key).toBe('cancel_stage3');
    });

    it('stops after both have gone', () => {
        expect(dueCancelStage(CANCELLED, ['cancel_stage2', 'cancel_stage3'], ist('2026-11-09', '12:00'))).toBeNull();
    });

    it('never opens with the 20% message, even when picked up late', () => {
        expect(dueCancelStage(CANCELLED, [], ist('2026-11-06', '12:00'))?.key).toBe('cancel_stage2');
    });

    it('counts a PRE-PURCHASE message towards the gap', () => {
        // The automation passes nurture_last_sent_at when no win-back message
        // has gone yet: a 10% offer an hour after some other follow-up reads
        // as a malfunction.
        const anHourAgo = ist('2026-11-03', '15:00');
        expect(dueCancelStage(CANCELLED, [], ist('2026-11-03', '16:00'), anHourAgo)).toBeNull();
        expect(dueCancelStage(CANCELLED, [], ist('2026-11-03', '18:00'), anHourAgo)?.key).toBe('cancel_stage2');
    });

    it('carries 10% then 20%', () => {
        const byKey = Object.fromEntries(cancelStages().map((s) => [s.key, s]));
        expect(byKey.cancel_stage2.discountPercent).toBe(10);
        expect(byKey.cancel_stage3.discountPercent).toBe(20);
    });
});

describe('template reuse', () => {
    const lead = { week: 30, main_concern: 'back_hip_pain', funnel_slug: 'prenatal-onwards-program' };

    it('falls back to the older nurture templates until C1/C2 are approved', () => {
        const byKey = Object.fromEntries(cancelStages().map((s) => [s.key, s]));
        expect(packTemplateForCancelStage('cancel_stage2')).toBeUndefined();
        expect(legacyTemplateForStage(asTemplateStage(byKey.cancel_stage2).key)).toBe('funnel_nurture_2');
        expect(legacyTemplateForStage(asTemplateStage(byKey.cancel_stage3).key)).toBe('funnel_nurture_3');
    });

    it('uses C1/C2 once approved, independent of A2 being approved', () => {
        env.msg91WaFunnelA2Template = 'funnel_a2';
        env.msg91WaFunnelC1Template = 'funnel_c1';
        try {
            expect(packTemplateForCancelStage('cancel_stage2')).toBe('funnel_c1');
            // C2 not approved: its fallback is still the OLD nurture 3, never A3.
            expect(packTemplateForCancelStage('cancel_stage3')).toBeUndefined();
            expect(legacyTemplateForStage('stage3')).toBe('funnel_nurture_3');
        } finally {
            env.msg91WaFunnelA2Template = undefined;
            env.msg91WaFunnelC1Template = undefined;
        }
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
