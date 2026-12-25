import { describe, test, expect, vi, afterEach } from 'vitest';
import {
    isDayScheduleActive,
    isScheduleWeekActive,
    getISTWeekIndex,
    sanitizeWeekInterval
} from '@/utils/istDateUtils';
import { filterMaterialsBySchedule } from '@/utils/displayFilter';
import { materialsUnlockingToday } from '@/services/BackgroundAutomation/dailyVideoReminder';
import {
    isDayScheduleActiveIST,
    isScheduleWeekActiveIST,
    getISTWeekIndex as clientWeekIndex
} from '../../../../client/src/utils/istTimeUtils';

// The Smart Care "Partner yoga" setup: two Sunday videos alternating weekly.
// Anchors are stored like every other schedule date: IST midnight (18:30 UTC the day before).
const partner1 = {
    title: 'Partners yoga 1', display: 'student', automate: true, schedule_type: 'day',
    schedule_days: ['sunday'], schedule_week_interval: 2, schedule_anchor_date: '2026-12-26T18:30:00.000Z' // Sun 27 Dec
};
const partner2 = {
    title: 'Partners yoga 2', display: 'student', automate: true, schedule_type: 'day',
    schedule_days: ['sunday'], schedule_week_interval: 2, schedule_anchor_date: '2027-01-02T18:30:00.000Z' // Sun 3 Jan
};
const section = { display: 'student', automation: false };

const at = (isoIst: string) => new Date(`${isoIst}+05:30`);
const addDays = (d: Date, n: number) => new Date(d.getTime() + n * 86400000);
const repeatOf = (m: any) => ({ weekInterval: m.schedule_week_interval, anchorDate: m.schedule_anchor_date });
const visibleOn = (now: Date) =>
    [partner1, partner2].filter((m) => isDayScheduleActive(m.schedule_days, now, repeatOf(m))).map((m) => m.title);

describe('alternating Sunday partner yoga', () => {
    test('first Sundays: 1, 2, 1, 2, 1, 2', () => {
        const sundays = ['2026-12-27', '2027-01-03', '2027-01-10', '2027-01-17', '2027-01-24', '2027-01-31'];
        expect(sundays.map((d) => visibleOn(at(`${d}T10:00:00`)))).toEqual([
            ['Partners yoga 1'], ['Partners yoga 2'], ['Partners yoga 1'],
            ['Partners yoga 2'], ['Partners yoga 1'], ['Partners yoga 2']
        ]);
    });

    test('every Sunday for 2 years shows exactly one video, strictly alternating, across year ends', () => {
        let sunday = at('2026-12-27T07:00:00');
        let expected = 'Partners yoga 1';
        for (let i = 0; i < 104; i++) {
            expect(visibleOn(sunday)).toEqual([expected]);
            expected = expected === 'Partners yoga 1' ? 'Partners yoga 2' : 'Partners yoga 1';
            sunday = addDays(sunday, 7);
        }
    });

    test('never shows on any other day of the week', () => {
        let day = at('2026-12-28T12:00:00'); // Monday
        for (let i = 0; i < 84; i++) {
            const isSunday = day.toLocaleString('en-US', { timeZone: 'Asia/Kolkata', weekday: 'long' }) === 'Sunday';
            if (!isSunday) expect(visibleOn(day)).toEqual([]);
            day = addDays(day, 1);
        }
    });

    test('switches exactly at IST midnight, the whole Sunday and only the Sunday', () => {
        expect(visibleOn(at('2027-01-02T23:59:00'))).toEqual([]);                   // Sat night
        expect(visibleOn(at('2027-01-03T00:00:00'))).toEqual(['Partners yoga 2']);  // Sun 00:00
        expect(visibleOn(at('2027-01-03T23:59:00'))).toEqual(['Partners yoga 2']);  // Sun 23:59
        expect(visibleOn(at('2027-01-04T00:00:00'))).toEqual([]);                   // Mon 00:00
    });

    test('Sundays before the anchors keep the same alternation (no gap, no double)', () => {
        expect(visibleOn(at('2026-12-20T10:00:00'))).toEqual(['Partners yoga 2']);
        expect(visibleOn(at('2026-12-13T10:00:00'))).toEqual(['Partners yoga 1']);
    });
});

describe('week interval rules', () => {
    test('interval 1, missing, or invalid = every week (existing schedules unchanged)', () => {
        const sun = at('2027-01-03T10:00:00');
        expect(isDayScheduleActive(['sunday'], sun)).toBe(true);
        expect(isDayScheduleActive(['sunday'], sun, { weekInterval: 1, anchorDate: '2026-12-26T18:30:00.000Z' })).toBe(true);
        expect(isDayScheduleActive(['sunday'], sun, { weekInterval: null })).toBe(true);
        expect(isDayScheduleActive(['sunday'], sun, { weekInterval: 'abc' as any })).toBe(true);
    });

    test('interval > 1 with no valid anchor falls back to every week (shown, never silently hidden)', () => {
        const sun = at('2027-01-03T10:00:00');
        expect(isScheduleWeekActive({ weekInterval: 2 }, sun)).toBe(true);
        expect(isScheduleWeekActive({ weekInterval: 2, anchorDate: 'not a date' }, sun)).toBe(true);
    });

    test('anchor can be any day of its week (weeks run Monday to Sunday)', () => {
        const sun3Jan = at('2027-01-03T10:00:00'); // week of Mon 28 Dec - Sun 3 Jan
        // Any anchor inside Mon 28 Dec - Sun 3 Jan is the same week as Sun 3 Jan
        expect(isScheduleWeekActive({ weekInterval: 2, anchorDate: at('2026-12-28T00:00:00') }, sun3Jan)).toBe(true);
        expect(isScheduleWeekActive({ weekInterval: 2, anchorDate: at('2026-12-31T15:00:00') }, sun3Jan)).toBe(true);
        // An anchor in the previous week (Mon 21 - Sun 27 Dec) is one week off
        expect(isScheduleWeekActive({ weekInterval: 2, anchorDate: at('2026-12-27T23:59:00') }, sun3Jan)).toBe(false);
    });

    test('every 3 weeks', () => {
        const repeat = { weekInterval: 3, anchorDate: '2026-12-26T18:30:00.000Z' };
        const shown = [0, 1, 2, 3, 4, 5, 6].map((w) => isDayScheduleActive(['sunday'], addDays(at('2026-12-27T10:00:00'), 7 * w), repeat));
        expect(shown).toEqual([true, false, false, true, false, false, true]);
    });

    test('sanitizeWeekInterval clamps to 1..12', () => {
        expect(sanitizeWeekInterval(2)).toBe(2);
        expect(sanitizeWeekInterval('2')).toBe(2);
        expect(sanitizeWeekInterval(0)).toBe(1);
        expect(sanitizeWeekInterval(-3)).toBe(1);
        expect(sanitizeWeekInterval('x')).toBe(1);
        expect(sanitizeWeekInterval(99)).toBe(12);
    });
});

describe('student page (client) agrees with the server, always', () => {
    test('same week numbers and same visibility for every hour over 6 weeks, several schedules', () => {
        const schedules = [
            { days: ['sunday'], repeat: repeatOf(partner1) },
            { days: ['sunday'], repeat: repeatOf(partner2) },
            { days: ['monday', 'thursday'], repeat: { weekInterval: 3, anchorDate: '2027-01-05T18:30:00.000Z' } },
            { days: ['friday'], repeat: undefined }
        ];
        let t = at('2026-12-26T00:30:00');
        for (let h = 0; h < 6 * 7 * 24; h++) {
            expect(clientWeekIndex(t)).toBe(getISTWeekIndex(t));
            for (const s of schedules) {
                expect(isDayScheduleActiveIST(s.days, s.repeat, t)).toBe(isDayScheduleActive(s.days, t, s.repeat));
                expect(isScheduleWeekActiveIST(s.repeat, t)).toBe(isScheduleWeekActive(s.repeat, t));
            }
            t = new Date(t.getTime() + 3600000);
        }
    });
});

describe('real visibility filter + daily reminder', () => {
    afterEach(() => vi.useRealTimers());

    test('students see only that Sunday\'s video; admins see both', () => {
        vi.useFakeTimers();
        vi.setSystemTime(at('2027-01-03T09:00:00'));
        const forStudent = filterMaterialsBySchedule([partner1, partner2], section, 'student', 'u1').map((m: any) => m.title);
        expect(forStudent).toEqual(['Partners yoga 2']);
        const forAdmin = filterMaterialsBySchedule([partner1, partner2], section, 'admin', 'u1').map((m: any) => m.title);
        expect(forAdmin).toEqual(['Partners yoga 1', 'Partners yoga 2']);

        vi.setSystemTime(at('2027-01-10T09:00:00'));
        expect(filterMaterialsBySchedule([partner1, partner2], section, 'student', 'u1').map((m: any) => m.title)).toEqual(['Partners yoga 1']);
    });

    test('daily reminder names only that Sunday\'s video', () => {
        expect(materialsUnlockingToday(section, [partner1, partner2], at('2026-12-27T07:00:00'))).toEqual(['Partners yoga 1']);
        expect(materialsUnlockingToday(section, [partner1, partner2], at('2027-01-03T07:00:00'))).toEqual(['Partners yoga 2']);
        expect(materialsUnlockingToday(section, [partner1, partner2], at('2027-01-04T07:00:00'))).toEqual([]);
    });
});
