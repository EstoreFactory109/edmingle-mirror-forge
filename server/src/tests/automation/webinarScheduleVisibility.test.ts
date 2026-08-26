import { describe, test, expect } from 'vitest';
import { filterMaterialsBySchedule } from '@/utils/displayFilter';

/**
 * Leak guard for the `webinar_schedules_for_students` automation type.
 *
 * These sections are delivered over WhatsApp by WebinarScheduleAutomationService
 * and must NEVER be rendered in the student dashboard - the material carries a
 * webinar link that would otherwise ship in an API payload to every student on
 * the course, including on days the webinar isn't running.
 *
 * Also pins that adding this type changed nothing for video_schedules_for_trainers.
 */

const TODAY_IST = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric', month: '2-digit', day: '2-digit',
}).format(new Date());

const TODAY_IST_WEEKDAY = new Date()
    .toLocaleString('en-US', { timeZone: 'Asia/Kolkata', weekday: 'long' })
    .toLowerCase();

const makeSection = (automationType: string) => ({
    automation: true,
    automation_type: automationType,
});

const webinarMaterial = (title: string, overrides: Record<string, unknown> = {}) => ({
    title,
    webinar_link: 'https://event.webinarjam.com/k50r1k/register/abc123',
    webinar_link_mode: 'single',
    webinar_schedule_type: 'date',
    webinar_schedule_date: TODAY_IST,
    user_display_dates: [],
    ...overrides,
});

describe('webinar_schedules_for_students - dashboard visibility', () => {
    test('hides materials from students even when scheduled for today', () => {
        const section = makeSection('webinar_schedules_for_students');
        const materials = [webinarMaterial('todays-webinar')];

        const visible = filterMaterialsBySchedule(materials, section, 'student', 'student-1');
        expect(visible).toHaveLength(0);
    });

    test('hides day-wise materials from students on a matching weekday', () => {
        const section = makeSection('webinar_schedules_for_students');
        const materials = [
            webinarMaterial('recurring-webinar', {
                webinar_schedule_type: 'day',
                webinar_schedule_days: [TODAY_IST_WEEKDAY],
                webinar_schedule_date: undefined,
            }),
        ];

        const visible = filterMaterialsBySchedule(materials, section, 'student', 'student-1');
        expect(visible).toHaveLength(0);
    });

    test('never leaks the webinar link to an anonymous requester', () => {
        const section = makeSection('webinar_schedules_for_students');
        const materials = [webinarMaterial('todays-webinar')];

        // No userId - the anonymous/optionalAuthenticate path.
        const visible = filterMaterialsBySchedule(materials, section, 'student');
        expect(JSON.stringify(visible)).not.toContain('webinarjam');
    });

    test('admins still see them (they configure the schedules)', () => {
        const section = makeSection('webinar_schedules_for_students');
        const materials = [webinarMaterial('todays-webinar')];

        const visible = filterMaterialsBySchedule(materials, section, 'admin');
        expect(visible).toHaveLength(1);
    });

    test('trainers still see them (to verify what is going out)', () => {
        const section = makeSection('webinar_schedules_for_students');
        const materials = [webinarMaterial('todays-webinar')];

        const visible = filterMaterialsBySchedule(materials, section, 'trainer');
        expect(visible).toHaveLength(1);
    });

    test('video_schedules_for_trainers is unaffected by the new branch', () => {
        // Same material shape as the video feature uses; the webinar early return
        // must not swallow it.
        const section = makeSection('video_schedules_for_trainers');
        const materials = [{
            title: 'todays-video',
            automate: true,
            schedule_type: 'date',
            schedule_date: TODAY_IST,
            user_display_dates: [],
        }];

        const visible = filterMaterialsBySchedule(materials, section, 'trainer');
        expect(visible.map((m: any) => m.title)).toEqual(['todays-video']);
    });
});
