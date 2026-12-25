import { describe, test, expect } from 'vitest';
import {
    materialUnlocksToday,
    materialsUnlockingToday,
    sectionCanRemind,
    istDayStart,
    accessEnded,
    sessionLabel
} from '@/services/BackgroundAutomation/dailyVideoReminder';

// Real shapes from the Smart Care Prenatal course.
const yoga = (day: string) => ({
    title: `Yoga (${day})`, display: 'student', automate: true, schedule_type: 'day', schedule_days: [day]
});
// Tuesday meditation: stored as 18:30 UTC the evening before = 00:00 IST Tuesday.
const meditation = { title: 'Omkar chanting', display: 'student', automate: true, schedule_date: '2026-12-28T18:30:00.000Z' };
const yogaSection = { display: 'student', automation: false };
const meditationSection = { display: 'all', automation: true, automation_type: 'video_schedules_for_trainers' };

// IST instants
const at = (isoIst: string) => new Date(`${isoIst}+05:30`);
const MON = at('2026-12-28T07:00:00');
const TUE = at('2026-12-29T07:00:00');
const WED = at('2026-12-30T07:00:00');
const THU = at('2026-12-31T07:00:00');
const FRI = at('2027-01-01T07:00:00');
const SAT = at('2027-01-02T07:00:00');
const SUN = at('2027-01-03T07:00:00');

describe('daily video reminder: which days send', () => {
    const yogaMaterials = [yoga('monday'), yoga('wednesday'), yoga('friday')];

    test('Mon/Wed/Fri send for the matching yoga video only', () => {
        expect(materialsUnlockingToday(yogaSection, yogaMaterials, MON)).toEqual(['Yoga (monday)']);
        expect(materialsUnlockingToday(yogaSection, yogaMaterials, WED)).toEqual(['Yoga (wednesday)']);
        expect(materialsUnlockingToday(yogaSection, yogaMaterials, FRI)).toEqual(['Yoga (friday)']);
    });

    test('Tue/Thu/Sat/Sun send nothing for yoga', () => {
        for (const day of [TUE, THU, SAT, SUN]) {
            expect(materialsUnlockingToday(yogaSection, yogaMaterials, day)).toEqual([]);
        }
    });

    test('date-wise meditation sends on its Tuesday only, not on day 2 of its 48h window', () => {
        expect(materialsUnlockingToday(meditationSection, [meditation], TUE)).toEqual(['Omkar chanting']);
        expect(materialsUnlockingToday(meditationSection, [meditation], WED)).toEqual([]);
        expect(materialsUnlockingToday(meditationSection, [meditation], MON)).toEqual([]);
    });

    test('a Tuesday with no scheduled meditation sends nothing', () => {
        const nextWeek = at('2027-01-05T07:00:00');
        expect(materialsUnlockingToday(meditationSection, [meditation], nextWeek)).toEqual([]);
    });

    test('uses the IST day, even just after IST midnight (still the previous day in UTC)', () => {
        const justAfterMidnightTue = at('2026-12-29T00:05:00'); // 28 Dec 18:35 UTC
        expect(materialUnlocksToday(meditation, justAfterMidnightTue)).toBe(true);
        expect(materialUnlocksToday(yoga('tuesday'), justAfterMidnightTue)).toBe(true);
        expect(materialUnlocksToday(yoga('monday'), justAfterMidnightTue)).toBe(false);
    });
});

describe('daily video reminder: what never sends', () => {
    test('materials without automation (always visible)', () => {
        expect(materialUnlocksToday({ display: 'student', automate: false, schedule_type: 'day', schedule_days: ['monday'] }, MON)).toBe(false);
    });

    test('materials hidden from students', () => {
        expect(materialUnlocksToday({ ...yoga('monday'), display: 'trainer' }, MON)).toBe(false);
        expect(materialUnlocksToday({ ...yoga('monday'), display: 'none' }, MON)).toBe(false);
    });

    test('automated material with no usable schedule', () => {
        expect(materialUnlocksToday({ display: 'all', automate: true }, MON)).toBe(false);
        expect(materialUnlocksToday({ display: 'all', automate: true, schedule_type: 'day', schedule_days: [] }, MON)).toBe(false);
        expect(materialUnlocksToday({ display: 'all', automate: true, schedule_date: 'not a date' }, MON)).toBe(false);
    });

    test('sections that are hidden or have their own delivery', () => {
        expect(sectionCanRemind({ display: 'trainer' })).toBe(false);
        expect(sectionCanRemind({ display: 'all', automation: true, automation_type: 'monthly_schedule' })).toBe(false);
        expect(sectionCanRemind({ display: 'all', automation: true, automation_type: 'webinar_schedules_for_students' })).toBe(false);
        expect(sectionCanRemind({ display: 'all', automation: true, automation_type: 'automatic_suggestions' })).toBe(false);
        expect(materialsUnlockingToday({ display: 'trainer' }, [yoga('monday')], MON)).toEqual([]);
    });

    test('sections that can remind', () => {
        expect(sectionCanRemind(yogaSection)).toBe(true);
        expect(sectionCanRemind(meditationSection)).toBe(true);
    });
});

describe('istDayStart', () => {
    test('is 00:00 IST (18:30 UTC the previous day)', () => {
        expect(istDayStart(TUE).toISOString()).toBe('2026-12-28T18:30:00.000Z');
        expect(istDayStart(at('2026-12-29T23:59:00')).toISOString()).toBe('2026-12-28T18:30:00.000Z');
        expect(istDayStart(at('2026-12-29T00:00:00')).toISOString()).toBe('2026-12-28T18:30:00.000Z');
    });

    test('handles month and year boundaries', () => {
        expect(istDayStart(FRI).toISOString()).toBe('2026-12-31T18:30:00.000Z');
    });
});

describe('accessEnded', () => {
    test('access lasts through the whole expiry day (IST), ends the day after', () => {
        const expires = '2027-01-25T00:00:00.000Z'; // 25 Jan
        expect(accessEnded(expires, at('2027-01-25T07:00:00'))).toBe(false);
        expect(accessEnded(expires, at('2027-01-25T23:59:00'))).toBe(false);
        expect(accessEnded(expires, at('2027-01-26T07:00:00'))).toBe(true);
    });

    test('no expiry date never ends', () => {
        expect(accessEnded(null, at('2030-01-01T07:00:00'))).toBe(false);
        expect(accessEnded(undefined, at('2030-01-01T07:00:00'))).toBe(false);
    });
});

describe('sessionLabel', () => {
    test('one title as-is; several joined with " & "', () => {
        expect(sessionLabel(['P101 Prenatal Exercise Video (Monday)'])).toBe('P101 Prenatal Exercise Video (Monday)');
        expect(sessionLabel(['Partners yoga 1', 'Partners yoga 2'])).toBe('Partners yoga 1 & Partners yoga 2');
    });

    test('collapses newlines, tabs and runs of spaces WhatsApp would reject', () => {
        expect(sessionLabel(['Diwali special  Laxmi ma\tmeditation\n'])).toBe('Diwali special Laxmi ma meditation');
        expect(sessionLabel(['', '  '])).toBe('');
    });
});
