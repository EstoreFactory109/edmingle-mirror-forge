import { describe, it, expect, vi } from 'vitest';

/**
 * Weekly billing ("₹99 every week until cancelled") alongside monthly.
 *
 * The rule throughout: anything not explicitly weekly behaves exactly as
 * before, and a weekly customer is never sent "a month" wording.
 */

const env = vi.hoisted(() => ({
    funnelNurtureStage1Minutes: 45,
    funnelNurtureStage2At: '19:00',
    funnelNurtureStage3At: '11:00',
    funnelSequenceMinGapHours: 3,
    funnelNurtureStage2DiscountPercent: 10,
    funnelNurtureStage3DiscountPercent: 20,
    funnelCancelNurtureStage2Minutes: 120,
    funnelCancelNurtureStage3At: '11:00',
    funnelNurtureSendFromHourIst: 9,
    funnelNurtureSendToHourIst: 20,
    funnelPublicBaseUrl: 'https://app.pregnancy101.in',
    msg91WaFunnelNurture1Template: 'legacy_1',
    msg91WaFunnelNurture2Template: 'legacy_2',
    msg91WaFunnelNurture3Template: 'legacy_3',
    msg91WaFunnelA1Template: 'a1',
    msg91WaFunnelA2Template: 'a2_monthly',
    msg91WaFunnelA3Template: 'a3_monthly',
    msg91WaFunnelA2WeeklyTemplate: undefined as string | undefined,
    msg91WaFunnelA3WeeklyTemplate: undefined as string | undefined,
    msg91WaFunnelC1Template: 'c1_monthly',
    msg91WaFunnelC2Template: 'c2_monthly',
    msg91WaFunnelC1WeeklyTemplate: undefined as string | undefined,
    msg91WaFunnelC2WeeklyTemplate: undefined as string | undefined,
    msg91WaFunnelB1Template: 'b1',
    msg91WaFunnelB4Template: 'b4',
    msg91WaFunnelB5Template: 'b5',
    msg91WaFunnelB7Template: 'b7',
    msg91WaFunnelB8Template: 'b8_monthly',
    msg91WaFunnelB8WeeklyTemplate: undefined as string | undefined,
}));
vi.mock('@/config/configurations', () => ({ env }));

import { normalizeBillingInterval, perPeriod, periodAdjective, periodWord } from '@/services/Payments/billingInterval';
import { mandateDurationFor, weeklyMandateDuration } from '@/services/Payments/mandateDuration';
import { discountedWholeRupeesPaise } from '@/services/Funnel/nurtureDiscount';
import { discountedMonthlyLabel, discountedPriceLabel, nurtureStages, packBodyValues, templateForStage } from '@/services/Funnel/funnelNurture';
import { packTemplateForCancelStage } from '@/services/Funnel/funnelCancelNurture';
import { templateForDemoWeek } from '@/services/Funnel/funnelDemoWeek';

describe('billing interval', () => {
    it('only an explicit "weekly" is weekly; missing or unknown is monthly', () => {
        expect(normalizeBillingInterval('weekly')).toBe('weekly');
        for (const v of ['monthly', undefined, null, '', 'daily', 'WEEKLY']) {
            expect(normalizeBillingInterval(v)).toBe('monthly');
        }
    });

    it('words for copy', () => {
        expect([periodWord('weekly'), perPeriod('weekly'), periodAdjective('weekly')]).toEqual(['week', '/week', 'weekly']);
        expect([periodWord(undefined), perPeriod(undefined), periodAdjective(undefined)]).toEqual(['month', '/month', 'monthly']);
    });
});

describe('mandate length', () => {
    it('weekly is a fixed cap for everybody', () => {
        expect(weeklyMandateDuration(104)).toEqual({ totalCount: 104, reason: 'weekly_fixed' });
        expect(weeklyMandateDuration(0).totalCount).toBe(1);
        expect(weeklyMandateDuration(5000).totalCount).toBe(1200);
    });

    it('monthly is still sized to the due date', () => {
        const startAt = new Date('2026-12-08T00:00:00Z');
        const r = mandateDurationFor({
            dueDate: new Date('2027-04-08T00:00:00Z'), startAt,
            bufferMonths: 1, minCycles: 1, fallbackCycles: 12
        });
        expect(r).toEqual({ totalCount: 6, reason: 'due_date' });
    });
});

describe('discount rounding', () => {
    it('weekly rounds DOWN to a whole rupee: ₹99 -> ₹89 (10%) and ₹79 (20%)', () => {
        expect(discountedWholeRupeesPaise(9900, 10)).toBe(8900);
        expect(discountedWholeRupeesPaise(9900, 20)).toBe(7900);
    });

    it('the WhatsApp label quotes exactly what checkout charges', () => {
        expect(discountedPriceLabel(9900, 10, 'weekly')).toBe('₹89');
        expect(discountedPriceLabel(9900, 20, 'weekly')).toBe('₹79');
        // Monthly unchanged.
        expect(discountedPriceLabel(100000, 10)).toBe('₹900');
        expect(discountedMonthlyLabel(108000, 20)).toBe('₹864');
    });

    it('offer bodies carry the weekly price for weekly funnels', () => {
        const stage2 = nurtureStages().find((s) => s.key === 'stage2')!;
        expect(packBodyValues(stage2, 'Priya', 'https://l', 9900, 'weekly')).toEqual(['Priya', '₹89', 'https://l']);
        expect(packBodyValues(stage2, 'Priya', 'https://l', 100000)).toEqual(['Priya', '₹900', 'https://l']);
    });
});

describe('template choice never sends "a month" to a weekly customer', () => {
    it('nurture A2/A3: weekly uses its own template, else the price-free legacy one', () => {
        expect(templateForStage('stage2', 'weekly')).toEqual({ name: 'legacy_2', copy: 'legacy' });
        expect(templateForStage('stage3', 'weekly')).toEqual({ name: 'legacy_3', copy: 'legacy' });
        env.msg91WaFunnelA2WeeklyTemplate = 'a2_weekly';
        try {
            expect(templateForStage('stage2', 'weekly')).toEqual({ name: 'a2_weekly', copy: 'pack' });
        } finally {
            env.msg91WaFunnelA2WeeklyTemplate = undefined;
        }
        // Monthly and the price-free A1 are untouched.
        expect(templateForStage('stage2')).toEqual({ name: 'a2_monthly', copy: 'pack' });
        expect(templateForStage('stage1', 'weekly')).toEqual({ name: 'a1', copy: 'pack' });
    });

    it('win-back C1/C2: no weekly template means no pack template (caller falls back to legacy)', () => {
        expect(packTemplateForCancelStage('cancel_stage2', 'weekly')).toBeUndefined();
        expect(packTemplateForCancelStage('cancel_stage2')).toBe('c1_monthly');
        env.msg91WaFunnelC1WeeklyTemplate = 'c1_weekly';
        try {
            expect(packTemplateForCancelStage('cancel_stage2', 'weekly')).toBe('c1_weekly');
        } finally {
            env.msg91WaFunnelC1WeeklyTemplate = undefined;
        }
    });

    it('demo week B8: weekly gets the weekly template or nothing', () => {
        expect(templateForDemoWeek('B8', 'weekly')).toBeUndefined();
        expect(templateForDemoWeek('B8')).toBe('b8_monthly');
        expect(templateForDemoWeek('B7', 'weekly')).toBe('b7');
    });
});
