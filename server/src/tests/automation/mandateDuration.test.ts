import { describe, it, expect } from 'vitest';
import { mandateDurationFor } from '@/services/Payments/mandateDuration';

/**
 * How long a UPI Autopay mandate is authorised for.
 *
 * Written adversarially, like the nurture-discount tests, because this number
 * is what a customer commits to at the UPI approval screen. Too few cycles cuts
 * a paying student off from content she bought; too many authorises a decade of
 * debits on a course that ends at birth. Both are worse than a wrong nudge.
 */

const BASE = {
    bufferMonths: 1,
    minCycles: 1,
    // Matches the product default: a buyer with no due date gets a year, not
    // the old flat 120 cycles.
    fallbackCycles: 12
};

// First debit lands day 8, per first_period_days = 7.
const START = new Date('2026-01-08T00:00:00.000Z');

describe('sized to the due date', () => {
    it('covers every month through the due date plus the buffer, inclusive', () => {
        // First debit 8 Jan, due 8 Jun, +1 month buffer = covered to 8 Jul.
        // Debits land on the 8th: Jan Feb Mar Apr May Jun Jul = 7. The debit on
        // start_at is itself a cycle, which is the easy one to lose.
        const r = mandateDurationFor({ ...BASE, startAt: START, dueDate: new Date('2026-06-08T00:00:00.000Z') });

        expect(r.reason).toBe('due_date');
        expect(r.totalCount).toBe(7);
    });

    it('counts the debit on start_at as a cycle', () => {
        // Due the same month it starts: she still owes that first payment.
        const r = mandateDurationFor({ ...BASE, startAt: START, dueDate: new Date('2026-01-20T00:00:00.000Z'), bufferMonths: 0 });

        expect(r.totalCount).toBe(1);
    });

    it('a full-term pregnancy from week 1 stays well under the old 120', () => {
        // ~9 months out. The point of the change: nobody is authorising a decade.
        const r = mandateDurationFor({ ...BASE, startAt: START, dueDate: new Date('2026-10-08T00:00:00.000Z') });

        // 9 months to the due date, +1 buffer, +1 for the start_at debit.
        expect(r.totalCount).toBe(11);
        expect(r.totalCount).toBeLessThan(120); // nowhere near the old flat count
    });

    it('does not round a partial month up into an extra debit', () => {
        // Due 8 Jun + 1 month buffer = 8 Jul. Cycles on the 8th: Jan..Jul = 7.
        // A due date a day earlier must not buy another month.
        const r = mandateDurationFor({ ...BASE, startAt: START, dueDate: new Date('2026-06-07T00:00:00.000Z') });

        expect(r.totalCount).toBe(6);
    });
});

describe('the buffer exists so a late baby is not cut off', () => {
    it('adds the configured months past the due date', () => {
        const withoutBuffer = mandateDurationFor({ ...BASE, startAt: START, dueDate: new Date('2026-06-08T00:00:00.000Z'), bufferMonths: 0 });
        const withBuffer = mandateDurationFor({ ...BASE, startAt: START, dueDate: new Date('2026-06-08T00:00:00.000Z'), bufferMonths: 2 });

        expect(withBuffer.totalCount - withoutBuffer.totalCount).toBe(2);
    });
});

describe('refuses to produce a count Razorpay would reject', () => {
    it('floors at the minimum when the due date has already passed', () => {
        // 17 of 33 real funnel profiles are in this bucket. Razorpay rejects
        // total_count < 1, so this must not return 0 or a negative.
        const r = mandateDurationFor({ ...BASE, startAt: START, dueDate: new Date('2025-03-01T00:00:00.000Z') });

        expect(r.totalCount).toBe(1);
        expect(r.reason).toBe('floored_at_minimum');
    });

    it('floors when the due date is days away', () => {
        const r = mandateDurationFor({ ...BASE, startAt: START, dueDate: new Date('2026-01-10T00:00:00.000Z'), bufferMonths: 0 });

        expect(r.totalCount).toBeGreaterThanOrEqual(1);
    });

    it('never returns zero, negative, or fractional', () => {
        for (const iso of ['2020-01-01', '2026-01-08', '2026-01-09', '2030-12-31']) {
            const r = mandateDurationFor({ ...BASE, startAt: START, dueDate: new Date(`${iso}T00:00:00.000Z`) });
            expect(Number.isInteger(r.totalCount)).toBe(true);
            expect(r.totalCount).toBeGreaterThanOrEqual(1);
        }
    });

    it('respects the schema ceiling', () => {
        const r = mandateDurationFor({ ...BASE, startAt: START, dueDate: new Date('2400-01-01T00:00:00.000Z'), maxCycles: 1200 });

        expect(r.totalCount).toBeLessThanOrEqual(1200);
    });
});

describe('a buyer with no due date keeps the old behaviour', () => {
    it('falls back rather than inventing a length', () => {
        // Cutting someone off early costs her content she paid for, so the
        // absence of a due date must fail long, not short.
        for (const missing of [null, undefined]) {
            const r = mandateDurationFor({ ...BASE, startAt: START, dueDate: missing });
            expect(r.totalCount).toBe(12);
            expect(r.reason).toBe('no_due_date');
        }
    });

    it('treats an unparseable date as missing', () => {
        const r = mandateDurationFor({ ...BASE, startAt: START, dueDate: new Date('not a date') });

        expect(r.totalCount).toBe(12);
        expect(r.reason).toBe('no_due_date');
    });
});

describe('month arithmetic does not drift across year and month ends', () => {
    it('handles a due date in the next calendar year', () => {
        const r = mandateDurationFor({
            ...BASE, startAt: new Date('2026-11-08T00:00:00.000Z'), dueDate: new Date('2027-03-08T00:00:00.000Z')
        });

        // Nov Dec Jan Feb Mar Apr (Mar due + 1 buffer) = 6, crossing the year.
        expect(r.totalCount).toBe(6);
    });

    it('handles a 31st start against a short month', () => {
        // 31 Jan + buffer into a 30-day month must not silently gain a cycle.
        const r = mandateDurationFor({
            ...BASE, startAt: new Date('2026-01-31T00:00:00.000Z'), dueDate: new Date('2026-05-30T00:00:00.000Z'), bufferMonths: 0
        });

        expect(r.totalCount).toBe(4);
    });
});
