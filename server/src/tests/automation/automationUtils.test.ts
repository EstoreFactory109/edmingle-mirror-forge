import { describe, test, expect, beforeAll, afterAll, afterEach, vi } from 'vitest';
import {
    AUTOMATION_VISIBILITY_HOURS,
    isWithinStartDayWindow,
    hasStartDayWindowExpired,
    isAutomationActive,
} from '@/utils/automationUtils';

// These utils console.log heavily; keep test output readable.
beforeAll(() => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
});
afterAll(() => {
    vi.restoreAllMocks();
});
afterEach(() => {
    vi.useRealTimers();
});

// 2024-01-01 is a Monday — anchor all window math to it.
const MON_00 = new Date(2024, 0, 1, 0, 0, 0); // Mon 00:00 (local)
const hoursAfterMonday = (h: number) => new Date(MON_00.getTime() + h * 3600_000);

describe('automatic_suggestions visibility window is 96h', () => {
    test('the constant is 96', () => {
        expect(AUTOMATION_VISIBILITY_HOURS).toBe(96);
    });

    test('isWithinStartDayWindow: still visible at 73h after start day (covers all of the 4th day)', () => {
        vi.useFakeTimers();
        vi.setSystemTime(hoursAfterMonday(73)); // Thu 01:00
        expect(isWithinStartDayWindow('Monday')).toBe(true);
    });

    test('isWithinStartDayWindow: hidden once 96h has elapsed', () => {
        vi.useFakeTimers();
        vi.setSystemTime(hoursAfterMonday(97)); // Fri 01:00
        expect(isWithinStartDayWindow('Monday')).toBe(false);
    });

    test('hasStartDayWindowExpired: a 73h-old selection is kept (would have expired at 72h before)', () => {
        vi.useFakeTimers();
        vi.setSystemTime(hoursAfterMonday(73));
        // Selected Monday morning, inside the window.
        const selectedAt = hoursAfterMonday(10);
        expect(hasStartDayWindowExpired('Monday', selectedAt)).toBe(false);
    });

    test('hasStartDayWindowExpired: selection removed after the 96h window ends', () => {
        vi.useFakeTimers();
        vi.setSystemTime(hoursAfterMonday(97));
        const selectedAt = hoursAfterMonday(10);
        expect(hasStartDayWindowExpired('Monday', selectedAt)).toBe(true);
    });

    test('explicit windowHours arg still overrides (regression guard)', () => {
        vi.useFakeTimers();
        vi.setSystemTime(hoursAfterMonday(50));
        // Force the old 48h window: 50h in should now be expired/hidden.
        expect(isWithinStartDayWindow('Monday', 48)).toBe(false);
        expect(hasStartDayWindowExpired('Monday', hoursAfterMonday(10), 48)).toBe(true);
    });
});

describe('other automation behavior is unaffected by the window change', () => {
    test("'months' period is governed by its date range, not the 96h window", () => {
        vi.useFakeTimers();
        // Now sits inside a months range that is far wider/narrower than any hour window.
        vi.setSystemTime(new Date(2024, 5, 15, 12, 0, 0)); // 15 Jun 2024
        const start = new Date(2024, 5, 1);
        const end = new Date(2024, 5, 30);

        expect(
            isAutomationActive(true, 'automatic_suggestions', 'months', undefined, undefined, start, end)
        ).toBe(true);

        // Outside the range -> inactive, regardless of the 96h constant.
        const pastEnd = new Date(2024, 4, 30);
        expect(
            isAutomationActive(true, 'automatic_suggestions', 'months', undefined, undefined, start, pastEnd)
        ).toBe(false);
    });

    test('non automatic_suggestions types are never active via this util', () => {
        expect(isAutomationActive(true, 'monthly_schedule', 'days', 'Monday')).toBe(false);
        expect(isAutomationActive(true, 'video_schedules_for_trainers', 'days', 'Monday')).toBe(false);
    });
});
