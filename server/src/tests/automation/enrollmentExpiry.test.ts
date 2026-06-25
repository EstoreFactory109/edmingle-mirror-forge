import { describe, test, expect, afterEach, vi } from 'vitest';
import { isEnrollmentExpired } from '@/utils/enrollmentExpiration';

// isEnrollmentExpired calls `new Date()` internally, so pin "today" with fake
// timers for deterministic results. 25 Jun 2026 — the day the dashboard bug
// was reported (course expiring 16 Jul 2026 was wrongly shown as expired).
const setToday = (y: number, m0: number, d: number) => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(y, m0, d, 12, 0, 0));
};

afterEach(() => {
    vi.useRealTimers();
});

describe('isEnrollmentExpired — backend source of truth (date-only)', () => {
    test('REGRESSION (Shalaka): expire_date 16 Jul 2026, today 25 Jun 2026 => NOT expired', () => {
        setToday(2026, 5, 25);
        expect(isEnrollmentExpired({ expire_date: new Date(2026, 6, 16) })).toBe(false);
        // Same as the ISO value actually stored on her enrollment:
        expect(isEnrollmentExpired({ expire_date: '2026-07-16T11:31:10.566Z' })).toBe(false);
    });

    test('expire_date in the past => expired', () => {
        setToday(2026, 5, 25);
        expect(isEnrollmentExpired({ expire_date: new Date(2026, 5, 1) })).toBe(true);
    });

    test('expires today => NOT expired (date-only comparison is inclusive)', () => {
        setToday(2026, 5, 25);
        // expire_date earlier in the same day must still count as valid.
        expect(isEnrollmentExpired({ expire_date: new Date(2026, 5, 25, 0, 0, 0) })).toBe(false);
    });

    test('expired the day before => expired', () => {
        setToday(2026, 5, 25);
        expect(isEnrollmentExpired({ expire_date: new Date(2026, 5, 24, 23, 59, 59) })).toBe(true);
    });

    test('no expire_date / no enrollment => never expired', () => {
        setToday(2026, 5, 25);
        expect(isEnrollmentExpired({ expire_date: null })).toBe(false);
        expect(isEnrollmentExpired({})).toBe(false);
        expect(isEnrollmentExpired(null)).toBe(false);
    });
});
