import { describe, it, expect, vi } from 'vitest';

/**
 * Stage selection, quiet hours and copy substitution.
 *
 * Pure functions, so these run without a database, a clock or MSG91 — which is
 * the point of keeping them out of the cron service.
 */

vi.mock('@/config/configurations', () => ({
    env: {
        funnelNurtureStage1Hours: 1,
        funnelNurtureStage2Hours: 24,
        funnelNurtureStage3Hours: 48,
        funnelNurtureMinGapHours: 24,
        funnelNurtureStage2DiscountPercent: 10,
        funnelNurtureStage3DiscountPercent: 20,
        funnelNurtureStage2DiscountHours: 24,
        funnelNurtureStage3DiscountHours: 24,
        funnelNurtureSendFromHourIst: 9,
        funnelNurtureSendToHourIst: 21,
        funnelPublicBaseUrl: 'https://app.pregnancy101.in',
        msg91WaFunnelNurture1Template: 'funnel_nurture_1',
        msg91WaFunnelNurture2Template: 'funnel_nurture_2',
        msg91WaFunnelNurture3Template: 'funnel_nurture_3'
    }
}));

import {
    bodyValuesForStage,
    concernPhrase,
    dueStage,
    funnelLink,
    isWithinSendWindow,
    nurtureStages,
    templateForStage
} from '@/services/Funnel/funnelNurture';

const HOURS = (n: number) => n * 60 * 60 * 1000;
const registeredAgo = (hours: number) => new Date(Date.now() - HOURS(hours));

describe('stage selection', () => {
    it('sends nothing before the first stage is due', () => {
        expect(dueStage(registeredAgo(0.5), [])).toBeNull();
    });

    it('sends stage1 once an hour has passed', () => {
        expect(dueStage(registeredAgo(1.5), [])?.key).toBe('stage1');
    });

    it('sends stage2 the next day', () => {
        expect(dueStage(registeredAgo(25), ['stage1'])?.key).toBe('stage2');
    });

    it('sends stage3 the day after that', () => {
        expect(dueStage(registeredAgo(49), ['stage1', 'stage2'])?.key).toBe('stage3');
    });

    it('stops once all three have gone', () => {
        expect(dueStage(registeredAgo(200), ['stage1', 'stage2', 'stage3'])).toBeNull();
    });

    it('never skips ahead, even for a lead picked up late', () => {
        // Three days old and nothing sent — e.g. the feature was switched on
        // after she registered. Stage 3 says "last one from us", so it must not
        // be the first thing she ever receives.
        expect(dueStage(registeredAgo(72), [])?.key).toBe('stage1');
    });

    it('delivers one stage per run rather than a burst', () => {
        const overdue = registeredAgo(72);
        expect(dueStage(overdue, [])?.key).toBe('stage1');
        expect(dueStage(overdue, ['stage1'])?.key).toBe('stage2');
        expect(dueStage(overdue, ['stage1', 'stage2'])?.key).toBe('stage3');
    });

    it('holds the next stage until a full gap has passed since the last message', () => {
        // The catch-up case: registered 3 days ago, stage1 only just sent. Every
        // registration-based threshold is already passed, so without the gap
        // stage2 would land minutes after stage1 and read as a malfunction.
        const justSent = new Date(Date.now() - HOURS(0.5));
        expect(dueStage(registeredAgo(72), ['stage1'], new Date(), justSent)).toBeNull();
    });

    it('releases the next stage once the gap has elapsed', () => {
        const aDayAgo = new Date(Date.now() - HOURS(25));
        expect(dueStage(registeredAgo(72), ['stage1'], new Date(), aDayAgo)?.key).toBe('stage2');
    });

    it('still respects the registration threshold, not just the gap', () => {
        // Gap satisfied, but she only registered 2h ago — stage2 is not due.
        const longAgo = new Date(Date.now() - HOURS(30));
        expect(dueStage(registeredAgo(2), ['stage1'], new Date(), longAgo)).toBeNull();
    });

    it('carries the right discount on each stage', () => {
        const byKey = Object.fromEntries(nurtureStages().map((s) => [s.key, s]));
        expect(byKey.stage1.discountPercent).toBe(0);
        expect(byKey.stage2.discountPercent).toBe(10);
        expect(byKey.stage3.discountPercent).toBe(20);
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
        expect(isWithinSendWindow(at(20))).toBe(true);
    });

    it('opens at 9 and closes at 21 IST', () => {
        expect(isWithinSendWindow(at(9))).toBe(true);
        expect(isWithinSendWindow(at(21))).toBe(false);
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

    it('maps each stage to its own template', () => {
        expect(templateForStage('stage1')).toBe('funnel_nurture_1');
        expect(templateForStage('stage2')).toBe('funnel_nurture_2');
        expect(templateForStage('stage3')).toBe('funnel_nurture_3');
    });
});
