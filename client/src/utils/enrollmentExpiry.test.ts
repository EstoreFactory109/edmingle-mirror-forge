import { describe, test, expect } from 'vitest';
import { computeEnrollmentExpiry } from './enrollmentExpiry';

// Fixed "today" so the tests are deterministic regardless of when they run.
const TODAY = new Date(2026, 5, 25); // 25 Jun 2026 (month is 0-based)
const future = new Date(2026, 6, 16); // 16 Jul 2026
const past = new Date(2026, 5, 1); // 1 Jun 2026

describe('computeEnrollmentExpiry — what the student sees', () => {
    test("REGRESSION (Shalaka): active + paid + future date => NOT expired", () => {
        const result = computeEnrollmentExpiry(
            { status: 'active', payment_status: 'paid', is_trial: false, expire_date: future },
            TODAY,
        );
        expect(result.isExpired).toBe(false);
        expect(result.daysUntilExpiry).toBe(21);
        expect(result.isExpiringSoon).toBe(false);
    });

    test('paid course past its expire_date => expired', () => {
        const result = computeEnrollmentExpiry(
            { status: 'active', payment_status: 'paid', is_trial: false, expire_date: past },
            TODAY,
        );
        expect(result.isExpired).toBe(true);
    });

    test('expires today => still valid (date-only, inclusive)', () => {
        const result = computeEnrollmentExpiry(
            { status: 'active', payment_status: 'paid', is_trial: false, expire_date: TODAY },
            TODAY,
        );
        expect(result.isExpired).toBe(false);
        expect(result.daysUntilExpiry).toBe(0);
        expect(result.isExpiringSoon).toBe(true);
    });

    test('inactive (non-trial) => expired even with a future date', () => {
        const result = computeEnrollmentExpiry(
            { status: 'inactive', payment_status: 'paid', is_trial: false, expire_date: future },
            TODAY,
        );
        expect(result.isExpired).toBe(true);
    });

    test('unpaid (non-trial) => expired even with a future date', () => {
        const result = computeEnrollmentExpiry(
            { status: 'active', payment_status: 'unpaid', is_trial: false, expire_date: future },
            TODAY,
        );
        expect(result.isExpired).toBe(true);
    });

    test('trial is judged by date only, NOT by its (by-design) unpaid status', () => {
        const active = computeEnrollmentExpiry(
            { status: 'active', payment_status: 'unpaid', is_trial: true, expire_date: future },
            TODAY,
        );
        expect(active.isExpired).toBe(false); // unpaid trial with future date is still valid

        const lapsed = computeEnrollmentExpiry(
            { status: 'active', payment_status: 'unpaid', is_trial: true, expire_date: past },
            TODAY,
        );
        expect(lapsed.isExpired).toBe(true);
    });

    test('isExpiringSoon: valid but within 7 days', () => {
        const in5 = computeEnrollmentExpiry(
            { status: 'active', payment_status: 'paid', expire_date: new Date(2026, 5, 30) }, // 30 Jun
            TODAY,
        );
        expect(in5).toMatchObject({ isExpired: false, daysUntilExpiry: 5, isExpiringSoon: true });

        const in10 = computeEnrollmentExpiry(
            { status: 'active', payment_status: 'paid', expire_date: new Date(2026, 6, 5) }, // 5 Jul
            TODAY,
        );
        expect(in10).toMatchObject({ isExpired: false, daysUntilExpiry: 10, isExpiringSoon: false });
    });

    test('no expire_date => never expires by date (paid/active stays valid)', () => {
        const result = computeEnrollmentExpiry(
            { status: 'active', payment_status: 'paid', is_trial: false },
            TODAY,
        );
        expect(result).toMatchObject({ isExpired: false, daysUntilExpiry: null, isExpiringSoon: false });
    });

    test('accepts ISO string expire_date (as returned by the API)', () => {
        const result = computeEnrollmentExpiry(
            { status: 'active', payment_status: 'paid', expire_date: '2026-07-16T11:31:10.566Z' },
            TODAY,
        );
        expect(result.isExpired).toBe(false);
    });

    test('REGRESSION (timezone): midnight-UTC expiry stays active on its last day for a US viewer', () => {
        // expire_date is stored as midnight UTC (how the API stores date-only expiries).
        // Naively reading it with local calendar getters made it read as the PREVIOUS
        // day for users west of UTC, expiring the course a day early. It must be judged
        // by its IST calendar day (1 Jul) for every viewer.
        const expiresJul1 = '2026-07-01T00:00:00.000Z';

        // A US viewer's clock at 11:00 PDT on 1 Jul (= 23:30 IST on 1 Jul).
        const nowInUS = new Date('2026-07-01T18:00:00.000Z');
        const result = computeEnrollmentExpiry(
            { status: 'active', payment_status: 'paid', is_trial: false, expire_date: expiresJul1 },
            nowInUS,
        );
        expect(result.isExpired).toBe(false); // still valid through the whole of 1 Jul, worldwide
        expect(result.daysUntilExpiry).toBe(0);

        // The day after (2 Jul, IST) it is expired everywhere.
        const nextDay = computeEnrollmentExpiry(
            { status: 'active', payment_status: 'paid', is_trial: false, expire_date: expiresJul1 },
            new Date('2026-07-02T18:00:00.000Z'),
        );
        expect(nextDay.isExpired).toBe(true);
    });
});
