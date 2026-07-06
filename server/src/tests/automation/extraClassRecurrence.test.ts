import { describe, test, expect } from 'vitest';
import {
    computeTimingsForDate,
    isRuleApplicable,
    validateRecurrence,
    formatTime12h,
    subtractHours,
    weekdayName,
} from '@/utils/extraClassRecurrence';
import { IExtraClassRecurrence } from '@/Types/Models.Types';

// Fixed reference points (local time). In 2024: Jan 1 = Monday, so:
//   Jan 6 = Saturday (first Saturday of Jan), Jan 7 = Sunday, Jan 13 = 2nd Saturday.
const T0 = { start_time: '19:00', end_time: '20:00' }; // 7 PM
const T1 = { start_time: '10:00', end_time: '11:00' }; // 10 AM
const ANCHOR = new Date(2024, 0, 7); // Sunday, start of a week

const rec = (over: Partial<IExtraClassRecurrence>): IExtraClassRecurrence => ({
    days: [6],
    timings: [T0],
    rule: 'WEEKLY_ALL',
    anchor_date: ANCHOR,
    ...over,
});

describe('computeTimingsForDate — WEEKLY_ALL', () => {
    test('single day/timing: fires on the chosen weekday only', () => {
        const r = rec({ days: [6], timings: [T0], rule: 'WEEKLY_ALL' });
        expect(computeTimingsForDate(r, new Date(2024, 0, 13))).toEqual([T0]); // Sat
        expect(computeTimingsForDate(r, new Date(2024, 0, 14))).toEqual([]);   // Sun (not chosen)
    });

    test('multi-day/2-timing: every chosen day gets both timings, every week', () => {
        const r = rec({ days: [1, 3, 6], timings: [T0, T1], rule: 'WEEKLY_ALL' }); // Mon,Wed,Sat
        expect(computeTimingsForDate(r, new Date(2024, 0, 8))).toEqual([T0, T1]);  // Mon
        expect(computeTimingsForDate(r, new Date(2024, 0, 10))).toEqual([T0, T1]); // Wed
        expect(computeTimingsForDate(r, new Date(2024, 0, 13))).toEqual([T0, T1]); // Sat
        expect(computeTimingsForDate(r, new Date(2024, 0, 9))).toEqual([]);        // Tue (not chosen)
    });
});

describe('computeTimingsForDate — WEEKLY_ALTERNATE', () => {
    test('rotates the two timings by week, anchored to anchor_date', () => {
        const r = rec({ days: [6], timings: [T0, T1], rule: 'WEEKLY_ALTERNATE' });
        expect(computeTimingsForDate(r, new Date(2024, 0, 13))).toEqual([T0]); // week 0 → T0
        expect(computeTimingsForDate(r, new Date(2024, 0, 20))).toEqual([T1]); // week 1 → T1
        expect(computeTimingsForDate(r, new Date(2024, 0, 27))).toEqual([T0]); // week 2 → T0
        expect(computeTimingsForDate(r, new Date(2024, 1, 3))).toEqual([T1]);  // week 3 → T1
    });
});

describe('computeTimingsForDate — WEEKLY_PER_DAY', () => {
    test('pairs sorted day[0]→timing[0], day[1]→timing[1]', () => {
        const r = rec({ days: [4, 2], timings: [T0, T1], rule: 'WEEKLY_PER_DAY' }); // Tue(2),Thu(4)
        expect(computeTimingsForDate(r, new Date(2024, 0, 9))).toEqual([T0]);  // Tue → sorted pos 0 → T0
        expect(computeTimingsForDate(r, new Date(2024, 0, 11))).toEqual([T1]); // Thu → sorted pos 1 → T1
        expect(computeTimingsForDate(r, new Date(2024, 0, 10))).toEqual([]);   // Wed (not chosen)
    });
});

describe('computeTimingsForDate — MONTHLY_* (first chosen weekday of the month)', () => {
    test('MONTHLY_ALL fires only on the first occurrence of the weekday each month', () => {
        const r = rec({ days: [6], timings: [T0], rule: 'MONTHLY_ALL' });
        expect(computeTimingsForDate(r, new Date(2024, 0, 6))).toEqual([T0]);  // 1st Saturday of Jan
        expect(computeTimingsForDate(r, new Date(2024, 0, 13))).toEqual([]);   // 2nd Saturday → skip
        expect(computeTimingsForDate(r, new Date(2024, 1, 3))).toEqual([T0]);  // 1st Saturday of Feb
    });

    test('MONTHLY_ALTERNATE rotates by month on the first weekday', () => {
        const r = rec({ days: [6], timings: [T0, T1], rule: 'MONTHLY_ALTERNATE' });
        expect(computeTimingsForDate(r, new Date(2024, 0, 6))).toEqual([T0]); // Jan (monthIndex 0)
        expect(computeTimingsForDate(r, new Date(2024, 1, 3))).toEqual([T1]); // Feb (monthIndex 1)
        expect(computeTimingsForDate(r, new Date(2024, 2, 2))).toEqual([T0]); // Mar (monthIndex 2)
        expect(computeTimingsForDate(r, new Date(2024, 1, 10))).toEqual([]);  // 2nd Sat of Feb → skip
    });
});

describe('isRuleApplicable', () => {
    test('ALL rules always apply', () => {
        expect(isRuleApplicable('WEEKLY_ALL', 1, 1)).toBe(true);
        expect(isRuleApplicable('MONTHLY_ALL', 5, 2)).toBe(true);
    });
    test('ALTERNATE requires exactly 2 timings', () => {
        expect(isRuleApplicable('WEEKLY_ALTERNATE', 3, 2)).toBe(true);
        expect(isRuleApplicable('WEEKLY_ALTERNATE', 3, 1)).toBe(false);
    });
    test('PER_DAY requires exactly 2 days AND 2 timings', () => {
        expect(isRuleApplicable('WEEKLY_PER_DAY', 2, 2)).toBe(true);
        expect(isRuleApplicable('WEEKLY_PER_DAY', 1, 2)).toBe(false);
        expect(isRuleApplicable('WEEKLY_PER_DAY', 3, 2)).toBe(false);
        expect(isRuleApplicable('MONTHLY_PER_DAY', 2, 1)).toBe(false);
    });
});

describe('validateRecurrence', () => {
    const ok = { days: [1, 3], timings: [T0, T1], rule: 'WEEKLY_ALTERNATE' };

    test('accepts a valid recurrence', () => {
        expect(validateRecurrence(ok)).toBeNull();
    });
    test('rejects empty / oversized day lists', () => {
        expect(validateRecurrence({ ...ok, days: [] })).toMatch(/1 to 7/);
    });
    test('rejects duplicate days', () => {
        expect(validateRecurrence({ ...ok, days: [1, 1] })).toMatch(/duplicate/);
    });
    test('rejects out-of-range weekday', () => {
        expect(validateRecurrence({ ...ok, days: [7] })).toMatch(/0-6/);
    });
    test('rejects bad timing (end not after start)', () => {
        expect(validateRecurrence({ ...ok, timings: [{ start_time: '10:00', end_time: '09:00' }], rule: 'WEEKLY_ALL' }))
            .toMatch(/end_time must be after/);
    });
    test('rejects a rule that is inapplicable to the selection', () => {
        expect(validateRecurrence({ days: [1], timings: [T0], rule: 'WEEKLY_ALTERNATE' })).toMatch(/not applicable/);
    });
    test('rejects an unknown rule', () => {
        expect(validateRecurrence({ ...ok, rule: 'NONSENSE' })).toMatch(/invalid/);
    });
});

describe('Q&A reminder time helpers', () => {
    test('formatTime12h renders 12-hour AM/PM', () => {
        expect(formatTime12h('10:00')).toBe('10:00 AM');
        expect(formatTime12h('19:00')).toBe('7:00 PM');
        expect(formatTime12h('00:30')).toBe('12:30 AM');
        expect(formatTime12h('12:05')).toBe('12:05 PM');
    });

    test('subtractHours computes the 2-hours-before cutoff', () => {
        expect(subtractHours('10:00', 2)).toBe('08:00');   // 10 AM class → 8 AM cutoff
        expect(subtractHours('19:00', 2)).toBe('17:00');   // 7 PM class → 5 PM cutoff
        expect(formatTime12h(subtractHours('19:00', 2))).toBe('5:00 PM');
        expect(subtractHours('01:00', 2)).toBe('23:00');   // wraps within the day
    });

    test('weekdayName returns the capitalized day', () => {
        expect(weekdayName(new Date(2024, 0, 13))).toBe('Saturday');
        expect(weekdayName(new Date(2024, 0, 11))).toBe('Thursday');
    });
});
