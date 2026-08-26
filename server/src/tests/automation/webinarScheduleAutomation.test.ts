import { describe, test, expect } from 'vitest';
import {
    isWebinarMaterialDueToday,
    isWebinarSendTimeReached,
    pendingStudentIdsForToday,
} from '@/services/BackgroundAutomation/webinarScheduleAutomation.service';
import { getISTDateNumber } from '@/utils/istDateUtils';

/**
 * Due-date / dedup logic for the webinar link automation.
 *
 * These are the decisions that determine whether a real WhatsApp message goes to
 * every enrolled student on a course, so they are tested as pure functions rather
 * than through the cron.
 */

// A fixed instant we can reason about precisely. 2024-06-03 is a Monday in IST.
const MONDAY_NOON_IST = new Date('2024-06-03T12:00:00+05:30');

const LINK = 'https://event.webinarjam.com/k50r1k/register/abc123';

const dateMaterial = (scheduleDate: string | Date | undefined, link: string = LINK) => ({
    webinar_link: link,
    webinar_schedule_type: 'date',
    webinar_schedule_date: scheduleDate,
});

const dayMaterial = (days: string[], link: string = LINK) => ({
    webinar_link: link,
    webinar_schedule_type: 'day',
    webinar_schedule_days: days,
});

describe('isWebinarMaterialDueToday - date-wise', () => {
    test('is due on its scheduled IST day', () => {
        const material = dateMaterial('2024-06-03T00:00:00+05:30');
        expect(isWebinarMaterialDueToday(material, MONDAY_NOON_IST)).toBe(true);
    });

    test('is NOT due the day after - the 48h display window must not apply to sends', () => {
        // This is the regression that matters most: reusing isScheduleDateActive
        // (visible for 48h from IST midnight) would send the same link twice.
        const yesterday = dateMaterial('2024-06-02T00:00:00+05:30');
        expect(isWebinarMaterialDueToday(yesterday, MONDAY_NOON_IST)).toBe(false);
    });

    test('is NOT due before its scheduled day', () => {
        const tomorrow = dateMaterial('2024-06-04T00:00:00+05:30');
        expect(isWebinarMaterialDueToday(tomorrow, MONDAY_NOON_IST)).toBe(false);
    });

    test('is NOT due with no date set', () => {
        expect(isWebinarMaterialDueToday(dateMaterial(undefined), MONDAY_NOON_IST)).toBe(false);
    });

    test('is NOT due with an unparseable date', () => {
        expect(isWebinarMaterialDueToday(dateMaterial('not-a-date'), MONDAY_NOON_IST)).toBe(false);
    });

    test('late-evening IST still counts as the same IST day', () => {
        // 23:30 IST on the scheduled day. A naive UTC comparison would have
        // already rolled over to the next date here.
        const lateIst = new Date('2024-06-03T23:30:00+05:30');
        expect(isWebinarMaterialDueToday(dateMaterial('2024-06-03T00:00:00+05:30'), lateIst)).toBe(true);
    });
});

describe('isWebinarMaterialDueToday - day-wise', () => {
    test('is due on a matching IST weekday', () => {
        expect(isWebinarMaterialDueToday(dayMaterial(['monday']), MONDAY_NOON_IST)).toBe(true);
    });

    test('is NOT due on a non-matching weekday', () => {
        expect(isWebinarMaterialDueToday(dayMaterial(['thursday']), MONDAY_NOON_IST)).toBe(false);
    });

    test('is NOT due with an empty weekday list', () => {
        expect(isWebinarMaterialDueToday(dayMaterial([]), MONDAY_NOON_IST)).toBe(false);
    });

    test('matches one weekday out of several', () => {
        expect(isWebinarMaterialDueToday(dayMaterial(['sunday', 'monday']), MONDAY_NOON_IST)).toBe(true);
    });
});

describe('isWebinarMaterialDueToday - the missing-link interlock', () => {
    test('a material with no webinar_link is never due, even when scheduled today', () => {
        // This is what keeps a section switched between automation types from
        // sending whatever URL happens to be lying around on the material.
        const material = dateMaterial('2024-06-03T00:00:00+05:30', '');
        expect(isWebinarMaterialDueToday(material, MONDAY_NOON_IST)).toBe(false);
    });

    test('a whitespace-only link counts as no link', () => {
        const material = dateMaterial('2024-06-03T00:00:00+05:30', '   ');
        expect(isWebinarMaterialDueToday(material, MONDAY_NOON_IST)).toBe(false);
    });

    test('a day-wise material with no link is never due', () => {
        expect(isWebinarMaterialDueToday(dayMaterial(['monday'], ''), MONDAY_NOON_IST)).toBe(false);
    });
});

describe('isWebinarSendTimeReached', () => {
    test('is false before the 8 AM IST send hour', () => {
        expect(isWebinarSendTimeReached(new Date('2024-06-03T07:45:00+05:30'))).toBe(false);
    });

    test('is true exactly at the send hour', () => {
        expect(isWebinarSendTimeReached(new Date('2024-06-03T08:00:00+05:30'))).toBe(true);
    });

    test('is true later in the day', () => {
        expect(isWebinarSendTimeReached(new Date('2024-06-03T21:15:00+05:30'))).toBe(true);
    });

    test('uses IST, not the host timezone', () => {
        // 04:00 UTC = 09:30 IST -> past the send hour, even though a UTC-based
        // getHours() would read 4 and decide it was too early.
        expect(isWebinarSendTimeReached(new Date('2024-06-03T04:00:00Z'))).toBe(true);
    });
});

describe('pendingStudentIdsForToday', () => {
    const TODAY = getISTDateNumber(MONDAY_NOON_IST);
    const candidates = ['s1', 's2', 's3'];

    test('returns everyone when nothing has been sent', () => {
        const material = {};
        expect(pendingStudentIdsForToday(material, candidates, TODAY)).toEqual(['s1', 's2', 's3']);
    });

    test("skips students already sent to today - this is what makes a 15-min tick idempotent", () => {
        const material = { webinar_sent_date: TODAY, webinar_sent_student_ids: ['s1', 's3'] };
        expect(pendingStudentIdsForToday(material, candidates, TODAY)).toEqual(['s2']);
    });

    test('returns nobody when everyone already got it', () => {
        const material = { webinar_sent_date: TODAY, webinar_sent_student_ids: ['s1', 's2', 's3'] };
        expect(pendingStudentIdsForToday(material, candidates, TODAY)).toEqual([]);
    });

    test("ignores a stamp from an earlier day, so the roster self-resets at IST midnight", () => {
        const material = { webinar_sent_date: 20240602, webinar_sent_student_ids: ['s1', 's2', 's3'] };
        expect(pendingStudentIdsForToday(material, candidates, TODAY)).toEqual(['s1', 's2', 's3']);
    });

    test('includes a student who enrolled after an earlier tick today', () => {
        const material = { webinar_sent_date: TODAY, webinar_sent_student_ids: ['s1', 's2'] };
        expect(pendingStudentIdsForToday(material, [...candidates, 's4'], TODAY)).toEqual(['s3', 's4']);
    });

    test('compares ObjectId-like values by string', () => {
        const material = {
            webinar_sent_date: TODAY,
            webinar_sent_student_ids: [{ toString: () => 's1' }],
        };
        expect(pendingStudentIdsForToday(material, candidates, TODAY)).toEqual(['s2', 's3']);
    });
});
