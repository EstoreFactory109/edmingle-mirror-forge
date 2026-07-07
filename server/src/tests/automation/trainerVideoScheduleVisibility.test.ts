import { describe, test, expect } from 'vitest';
import { filterMaterialsBySchedule } from '@/utils/displayFilter';

/**
 * Regression guard for the `video_schedules_for_trainers` automation type.
 *
 * The feature exists so a trainer sees ONLY the video scheduled for the current
 * IST day/date - not every video in the section. Previously trainers were blanket
 * exempted from the schedule filter, so all videos showed on any date.
 */

// A far-future date so its 48h visibility window is guaranteed NOT active today.
const FUTURE_DATE = '2999-01-01';

const makeSection = (automationType: string) => ({
    automation: true,
    automation_type: automationType,
});

const dateMaterial = (title: string, scheduleDate: string) => ({
    title,
    automate: true,
    schedule_type: 'date',
    schedule_date: scheduleDate,
    user_display_dates: [],
});

describe('video_schedules_for_trainers - trainer material visibility', () => {
    test('hides videos whose scheduled date is not active today (trainer)', () => {
        const section = makeSection('video_schedules_for_trainers');
        const materials = [
            dateMaterial('future-video', FUTURE_DATE),
        ];

        const visible = filterMaterialsBySchedule(materials, section, 'trainer');
        expect(visible).toHaveLength(0);
    });

    test("shows a video whose scheduled date's 48h window is active today (trainer)", () => {
        const section = makeSection('video_schedules_for_trainers');
        // IST calendar day of "now" - the window opens at IST midnight of this day.
        const nowIstDay = new Intl.DateTimeFormat('en-CA', {
            timeZone: 'Asia/Kolkata',
            year: 'numeric', month: '2-digit', day: '2-digit',
        }).format(new Date());

        const materials = [
            dateMaterial('today-video', nowIstDay),
            dateMaterial('future-video', FUTURE_DATE),
        ];

        const visible = filterMaterialsBySchedule(materials, section, 'trainer');
        expect(visible.map((m: any) => m.title)).toEqual(['today-video']);
    });

    test('other automation types still show trainers everything', () => {
        const section = makeSection('automatic_suggestions');
        const materials = [
            dateMaterial('future-video', FUTURE_DATE),
        ];

        const visible = filterMaterialsBySchedule(materials, section, 'trainer');
        expect(visible).toHaveLength(1);
    });

    test('admins always see everything, even on trainer video-schedule sections', () => {
        const section = makeSection('video_schedules_for_trainers');
        const materials = [
            dateMaterial('future-video', FUTURE_DATE),
        ];

        const visible = filterMaterialsBySchedule(materials, section, 'admin');
        expect(visible).toHaveLength(1);
    });
});
