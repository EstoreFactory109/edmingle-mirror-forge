import { describe, it, expect, vi } from 'vitest';

/**
 * Stage selection, quiet hours and copy substitution.
 *
 * Pure functions, so these run without a database, a clock or MSG91 — which is
 * the point of keeping them out of the cron service.
 */

const env = vi.hoisted(() => ({
    funnelNurtureStage1Minutes: 45,
    funnelNurtureStage2At: '19:00',
    funnelNurtureStage3At: '11:00',
    funnelSequenceMinGapHours: 3,
    funnelNurtureStage2DiscountPercent: 10,
    funnelNurtureStage3DiscountPercent: 20,
    funnelNurtureSendFromHourIst: 9,
    funnelNurtureSendToHourIst: 20,
    funnelPublicBaseUrl: 'https://app.pregnancy101.in',
    msg91WaFunnelNurture1Template: 'funnel_nurture_1',
    msg91WaFunnelNurture2Template: 'funnel_nurture_2',
    msg91WaFunnelNurture3Template: 'funnel_nurture_3',
    msg91WaFunnelA1Template: undefined as string | undefined,
    msg91WaFunnelA2Template: undefined as string | undefined,
    msg91WaFunnelA3Template: undefined as string | undefined,
}));
vi.mock('@/config/configurations', () => ({ env }));

import {
    bodyValuesForStage,
    concernPhrase,
    discountedMonthlyLabel,
    dueStage,
    funnelLink,
    isWithinSendWindow,
    nurtureStages,
    offerExpiresAt,
    packBodyValues,
    templateForStage
} from '@/services/Funnel/funnelNurture';

const ist = (date: string, time: string) => new Date(`${date}T${time}:00+05:30`);
// Signed up Monday 2 Nov, 10:00 IST.
const SIGNUP = ist('2026-11-02', '10:00');

describe('stage selection (A1 +45 min, A2 next day 7 PM, A3 the day after A2 at 11 AM)', () => {
    it('sends nothing before 45 minutes', () => {
        expect(dueStage(SIGNUP, [], ist('2026-11-02', '10:40'))).toBeNull();
    });

    it('sends A1 at 45 minutes', () => {
        expect(dueStage(SIGNUP, [], ist('2026-11-02', '10:45'))?.key).toBe('stage1');
    });

    it('holds A2 until 7 PM the next day', () => {
        const a1 = ist('2026-11-02', '10:45');
        expect(dueStage(SIGNUP, ['stage1'], ist('2026-11-02', '19:00'), a1)).toBeNull();
        expect(dueStage(SIGNUP, ['stage1'], ist('2026-11-03', '18:59'), a1)).toBeNull();
        expect(dueStage(SIGNUP, ['stage1'], ist('2026-11-03', '19:00'), a1)?.key).toBe('stage2');
    });

    it('sends A3 at 11 AM the day after A2 actually went', () => {
        const a2 = ist('2026-11-03', '19:00');
        expect(dueStage(SIGNUP, ['stage1', 'stage2'], ist('2026-11-04', '10:59'), a2)).toBeNull();
        expect(dueStage(SIGNUP, ['stage1', 'stage2'], ist('2026-11-04', '11:00'), a2)?.key).toBe('stage3');
    });

    it('times A3 from a late A2, never the same day', () => {
        // A2 only went out on the 4th (an outage): A3 waits for the 5th.
        const lateA2 = ist('2026-11-04', '09:30');
        expect(dueStage(SIGNUP, ['stage1', 'stage2'], ist('2026-11-04', '15:00'), lateA2)).toBeNull();
        expect(dueStage(SIGNUP, ['stage1', 'stage2'], ist('2026-11-05', '11:00'), lateA2)?.key).toBe('stage3');
    });

    it('a sign-up late in the evening still gets A2 the next evening', () => {
        const late = ist('2026-11-02', '23:30');
        expect(dueStage(late, ['stage1'], ist('2026-11-03', '19:00'), ist('2026-11-03', '09:00'))?.key).toBe('stage2');
    });

    it('stops once all three have gone', () => {
        expect(dueStage(SIGNUP, ['stage1', 'stage2', 'stage3'], ist('2026-11-09', '12:00'))).toBeNull();
    });

    it('never skips ahead, even for a lead picked up late', () => {
        // A3 says "last note from us", so it must not be the first thing she gets.
        expect(dueStage(SIGNUP, [], ist('2026-11-05', '12:00'))?.key).toBe('stage1');
    });

    it('a late pick-up is spaced out rather than sent as a burst', () => {
        const justSent = ist('2026-11-05', '11:00');
        expect(dueStage(SIGNUP, ['stage1'], ist('2026-11-05', '12:00'), justSent)).toBeNull();
        expect(dueStage(SIGNUP, ['stage1'], ist('2026-11-05', '14:00'), justSent)?.key).toBe('stage2');
    });

    it('carries the right discount on each stage', () => {
        const byKey = Object.fromEntries(nurtureStages().map((s) => [s.key, s]));
        expect(byKey.stage1.discountPercent).toBe(0);
        expect(byKey.stage2.discountPercent).toBe(10);
        expect(byKey.stage3.discountPercent).toBe(20);
    });
});

describe('offers', () => {
    it('on the older templates, last the 24 hours that copy promises', () => {
        const sent = ist('2026-11-03', '19:00');
        expect(offerExpiresAt(sent, 'legacy').getTime()).toBe(sent.getTime() + 24 * 3600e3);
    });

    it('end at midnight IST on the day they are sent ("join by tonight")', () => {
        expect(offerExpiresAt(ist('2026-11-03', '19:00')).toISOString()).toBe(ist('2026-11-04', '00:00').toISOString());
        expect(offerExpiresAt(ist('2026-11-04', '11:00')).toISOString()).toBe(ist('2026-11-05', '00:00').toISOString());
    });

    it('show the monthly price after the discount', () => {
        expect(discountedMonthlyLabel(100000, 10)).toBe('₹900');
        expect(discountedMonthlyLabel(100000, 20)).toBe('₹800');
        expect(discountedMonthlyLabel(108000, 20)).toBe('₹864');
    });
});

describe('quiet hours', () => {
    const at = (istHour: number) => {
        // Build a UTC instant that lands on the given IST hour.
        const utcHour = (istHour - 5.5 + 24) % 24;
        const d = new Date('2026-09-16T00:00:00.000Z');
        d.setUTCHours(Math.floor(utcHour), (utcHour % 1) * 60, 0, 0);
        return d;
    };

    it('does not message at 2am', () => {
        expect(isWithinSendWindow(at(2))).toBe(false);
    });

    it('does not message at 11pm', () => {
        expect(isWithinSendWindow(at(23))).toBe(false);
    });

    it('messages during the day', () => {
        expect(isWithinSendWindow(at(10))).toBe(true);
        expect(isWithinSendWindow(at(18))).toBe(true);
    });

    it('opens at 9 and closes at 8 PM IST', () => {
        expect(isWithinSendWindow(at(9))).toBe(true);
        expect(isWithinSendWindow(at(19))).toBe(true);
        expect(isWithinSendWindow(at(20))).toBe(false);
    });
});

describe('concern wording', () => {
    it('reads correctly inside "the ___ module"', () => {
        expect(concernPhrase('back_hip_pain')).toBe('back and hip pain');
        expect(concernPhrase('sleep')).toBe('sleep');
        expect(concernPhrase('delivery_anxiety')).toBe('delivery anxiety');
        expect(concernPhrase('weight_diet')).toBe('weight and diet');
    });

    it('rewrites the catch-all answer, which is unusable verbatim', () => {
        // The quiz label is "Nothing specific, I just want proper guidance" —
        // fine to click, impossible to put before the word "module".
        expect(concernPhrase('general')).toBe('week-by-week guidance');
    });

    it('falls back rather than dropping the message', () => {
        expect(concernPhrase(undefined)).toBe('week-by-week guidance');
        expect(concernPhrase('something_new_from_an_edited_funnel')).toBe('week-by-week guidance');
    });
});

describe('links', () => {
    it('sends her to her PLAN, not back to question one of the quiz', () => {
        // She already finished the quiz; /f/<slug> would restart it.
        expect(funnelLink('prenatal-onwards-program')).toBe('https://app.pregnancy101.in/f/prenatal-onwards-program/plan');
    });

    it('carries the offer token on the discount stages', () => {
        expect(funnelLink('prenatal-onwards-program', 'abc123')).toBe('https://app.pregnancy101.in/f/prenatal-onwards-program/plan?d=abc123');
    });
});

describe('message body values', () => {
    const lead = { week: 30, main_concern: 'back_hip_pain', funnel_slug: 'prenatal-onwards-program' };
    const stages = Object.fromEntries(nurtureStages().map((s) => [s.key, s]));

    it('stage1: name, week, the minted video link, plan link', () => {
        expect(bodyValuesForStage(stages.stage1 as any, lead, 'Priya', 'https://l/1', 'https://app.pregnancy101.in/r/vid123'))
            .toEqual(['Priya', '30', 'https://app.pregnancy101.in/r/vid123', 'https://l/1']);
    });

    it('stage1 is skipped without a minted video link, rather than leaking the raw URL', () => {
        // demo_video_url is deliberately never handed out raw; no token means
        // no stage 1.
        expect(bodyValuesForStage(stages.stage1 as any, lead, 'Priya', 'https://l/1', null)).toBeNull();
    });

    it('stage2: name, week, her concern, offer link', () => {
        expect(bodyValuesForStage(stages.stage2 as any, lead, 'Priya', 'https://l/2'))
            .toEqual(['Priya', '30', 'back and hip pain', 'https://l/2']);
    });

    it('stage3: name, week, offer link', () => {
        expect(bodyValuesForStage(stages.stage3 as any, lead, 'Priya', 'https://l/3'))
            .toEqual(['Priya', '30', 'https://l/3']);
    });

    it('refuses to send rather than produce "your week  plan"', () => {
        // MSG91 rejects empty parameters outright, and a half-filled message is
        // worse than none.
        expect(bodyValuesForStage(stages.stage1 as any, { ...lead, week: null }, 'Priya', 'https://l', 'https://v')).toBeNull();
        expect(bodyValuesForStage(stages.stage2 as any, { ...lead, week: 0 }, 'Priya', 'https://l')).toBeNull();
    });

    it('uses the older templates until the Fix Pack ones are approved', () => {
        expect(templateForStage('stage1')).toEqual({ name: 'funnel_nurture_1', copy: 'legacy' });
        expect(templateForStage('stage2')).toEqual({ name: 'funnel_nurture_2', copy: 'legacy' });
        expect(templateForStage('stage3')).toEqual({ name: 'funnel_nurture_3', copy: 'legacy' });
    });

    it('switches each stage to its Fix Pack template on its own, as each is approved', () => {
        env.msg91WaFunnelA2Template = 'funnel_a2';
        try {
            expect(templateForStage('stage1')).toEqual({ name: 'funnel_nurture_1', copy: 'legacy' });
            expect(templateForStage('stage2')).toEqual({ name: 'funnel_a2', copy: 'pack' });
        } finally {
            env.msg91WaFunnelA2Template = undefined;
        }
    });

    it('Fix Pack bodies: A1 is name + plan link; the offers add the discounted monthly price', () => {
        expect(packBodyValues(stages.stage1 as any, 'Priya', 'https://l/1', 100000)).toEqual(['Priya', 'https://l/1']);
        expect(packBodyValues(stages.stage2 as any, 'Priya', 'https://l/2', 100000)).toEqual(['Priya', '₹900', 'https://l/2']);
        expect(packBodyValues(stages.stage3 as any, 'Priya', 'https://l/3', 100000)).toEqual(['Priya', '₹800', 'https://l/3']);
    });

    it('an offer without a known monthly price is not sent', () => {
        expect(packBodyValues(stages.stage2 as any, 'Priya', 'https://l/2', null)).toBeNull();
    });
});
