import { describe, it, expect, vi } from 'vitest';

/**
 * Clock-time scheduling and the demo week's message plan. Pure, so no
 * database, MSG91 or real clock: every case pins an exact IST moment.
 */

const env = vi.hoisted(() => ({
    // Sat 7 Nov 2026 is a 10 AM live; the 14th 7 PM; the 21st 10 AM, …
    funnelLiveQaAnchorSaturday: '2026-11-07' as string | undefined,
    funnelLiveQaTimes: ['10:00', '19:00'],
    funnelBonusVideoUrl: 'https://youtube.com/playlist?list=QA',
    funnelLiveClassUrl: undefined as string | undefined,
    funnelPublicBaseUrl: 'https://app.pregnancy101.in',
    msg91WaFunnelB1Template: 'b1', msg91WaFunnelB4Template: 'b4', msg91WaFunnelB5Template: 'b5',
    msg91WaFunnelB7Template: 'b7', msg91WaFunnelB8Template: 'b8',
}));
vi.mock('@/config/configurations', () => ({ env }));

import {
    atIstClock, endOfIstDay, formatClock, formatIstDate, istWeekday, liveQaTimeOn, parseClock, saturdayOnOrAfter,
} from '@/services/Funnel/funnelSchedule';
import { demoWeekBodyValues, demoWeekSchedule, dueDemoWeekSlots } from '@/services/Funnel/funnelDemoWeek';

const ist = (date: string, time: string) => new Date(`${date}T${time}:00+05:30`);
const iso = (d: Date) => d.toISOString();
const byKey = (slots: { key: string }[]) => Object.fromEntries(slots.map((s) => [s.key, s])) as Record<string, any>;

describe('IST clock helpers', () => {
    it('places a clock time on the right IST day, even from a late-night UTC instant', () => {
        // 23:30 IST on the 2nd is 18:00 UTC on the 2nd; "next day 19:00" is the 3rd.
        expect(iso(atIstClock(ist('2026-11-02', '23:30'), 1, '19:00'))).toBe(iso(ist('2026-11-03', '19:00')));
        // 00:30 IST on the 3rd is still the 2nd in UTC; it is the 3rd in IST.
        expect(iso(atIstClock(ist('2026-11-03', '00:30'), 0, '11:00'))).toBe(iso(ist('2026-11-03', '11:00')));
    });

    it('"tonight" is the coming IST midnight', () => {
        expect(iso(endOfIstDay(ist('2026-11-03', '19:00')))).toBe(iso(ist('2026-11-04', '00:00')));
        expect(iso(endOfIstDay(ist('2026-11-03', '00:05')))).toBe(iso(ist('2026-11-04', '00:00')));
    });

    it('knows the IST weekday', () => {
        expect(istWeekday(ist('2026-11-07', '00:10'))).toBe(6); // Saturday, though still Friday in UTC
        expect(istWeekday(ist('2026-11-08', '09:00'))).toBe(0);
    });

    it('finds the Saturday on or after a day', () => {
        expect(istWeekday(saturdayOnOrAfter(ist('2026-11-04', '10:00')))).toBe(6);
        expect(iso(atIstClock(saturdayOnOrAfter(ist('2026-11-07', '21:00')), 0, '00:00'))).toBe(iso(ist('2026-11-07', '00:00')));
    });

    it('parses and formats clock times', () => {
        expect(parseClock('7:05')).toBe(425);
        expect(parseClock('24:00')).toBeNull();
        expect(formatClock('10:00')).toBe('10 AM');
        expect(formatClock('19:00')).toBe('7 PM');
        expect(formatClock('12:30')).toBe('12:30 PM');
        expect(formatIstDate(ist('2026-11-11', '00:30'))).toBe('11 November');
    });
});

describe('Saturday live calendar', () => {
    it('alternates the configured times week by week from the anchor', () => {
        expect(liveQaTimeOn(ist('2026-11-07', '12:00'))).toBe('10:00');
        expect(liveQaTimeOn(ist('2026-11-14', '12:00'))).toBe('19:00');
        expect(liveQaTimeOn(ist('2026-11-21', '12:00'))).toBe('10:00');
        expect(liveQaTimeOn(ist('2026-10-31', '12:00'))).toBe('19:00'); // before the anchor too
    });

    it('is silent for a non-Saturday or with no calendar set', () => {
        expect(liveQaTimeOn(ist('2026-11-06', '12:00'))).toBeNull();
        env.funnelLiveQaAnchorSaturday = undefined;
        try {
            expect(liveQaTimeOn(ist('2026-11-07', '12:00'))).toBeNull();
        } finally {
            env.funnelLiveQaAnchorSaturday = '2026-11-07';
        }
    });
});

describe('demo week schedule', () => {
    it('paid on a Monday: welcome now, Friday 6 PM, Saturday 9 AM (live at 10), day 5, day 6', () => {
        const paid = ist('2026-11-02', '14:00');
        const s = byKey(demoWeekSchedule(paid));
        expect(iso(s.B1.dueAt)).toBe(iso(paid));
        expect(iso(s.B4.dueAt)).toBe(iso(ist('2026-11-06', '18:00')));
        expect(iso(s.B5.dueAt)).toBe(iso(ist('2026-11-07', '09:00')));
        expect(iso(s.B5.staleAt)).toBe(iso(ist('2026-11-07', '10:00')));
        expect(iso(s.B7.dueAt)).toBe(iso(ist('2026-11-06', '18:00')));
        expect(iso(s.B8.dueAt)).toBe(iso(ist('2026-11-07', '11:00')));
        expect(s.B1.liveTime).toBe('10:00');
    });

    it('a week with the 7 PM live: B5 at 6 PM', () => {
        const s = byKey(demoWeekSchedule(ist('2026-11-09', '10:00')));
        expect(iso(s.B5.dueAt)).toBe(iso(ist('2026-11-14', '18:00')));
        expect(s.B4.liveTime).toBe('19:00');
    });

    it('paid on Saturday after the live: next Saturday, and that week\'s Friday', () => {
        const s = byKey(demoWeekSchedule(ist('2026-11-07', '12:00')));
        expect(s.B1.liveTime).toBe('19:00');
        expect(iso(s.B4.dueAt)).toBe(iso(ist('2026-11-13', '18:00')));
        expect(iso(s.B5.dueAt)).toBe(iso(ist('2026-11-14', '18:00')));
    });

    it('paid inside the last hour before the live: no "live in 1 hour", and no Friday message', () => {
        const s = byKey(demoWeekSchedule(ist('2026-11-07', '09:30')));
        expect(s.B5).toBeUndefined();
        expect(s.B4).toBeUndefined();
        expect(s.B1.liveTime).toBe('10:00');
    });

    it('paid on Friday evening after 6 PM: no Friday message, Saturday reminder still due', () => {
        const s = byKey(demoWeekSchedule(ist('2026-11-06', '18:30')));
        expect(s.B4).toBeUndefined();
        expect(iso(s.B5.dueAt)).toBe(iso(ist('2026-11-07', '09:00')));
    });

    it('without a live calendar only the day-5 and day-6 messages are planned', () => {
        env.funnelLiveQaAnchorSaturday = undefined;
        try {
            expect(demoWeekSchedule(ist('2026-11-02', '14:00')).map((s) => s.key)).toEqual(['B7', 'B8']);
        } finally {
            env.funnelLiveQaAnchorSaturday = '2026-11-07';
        }
    });
});

describe('what is due', () => {
    const paid = ist('2026-11-02', '14:00');
    const sub = (over: Record<string, unknown> = {}) => ({
        authenticated_at: paid, demo_week_sent: [] as string[], state: 'authenticated',
        cancel_requested_at: null, start_at: ist('2026-11-09', '14:00'), ...over,
    });
    const open = { optedOut: false, inQuietHours: false };
    const due = (now: Date, s = sub(), ctx = open) => dueDemoWeekSlots(s, now, ctx).map((x) => x.key);

    it('welcome right after payment, once', () => {
        expect(due(ist('2026-11-02', '14:05'))).toEqual(['B1']);
        expect(due(ist('2026-11-02', '14:05'), sub({ demo_week_sent: ['B1'] }))).toEqual([]);
    });

    it('nothing promotional or quiet-hours-bound outside 9 AM–8 PM, but the live reminder still goes', () => {
        const quiet = { optedOut: false, inQuietHours: true };
        expect(due(ist('2026-11-02', '14:05'), sub(), quiet)).toEqual([]);
        expect(due(ist('2026-11-07', '09:00'), sub({ demo_week_sent: ['B1', 'B4', 'B7'] }), quiet)).toEqual(['B5']);
    });

    it('a stale message is dropped, never sent late and wrong', () => {
        // "Rita is live tomorrow" on Saturday morning would be false.
        expect(due(ist('2026-11-07', '09:30'), sub({ demo_week_sent: ['B1', 'B7'] }))).toEqual(['B5']);
        expect(due(ist('2026-11-07', '10:00'), sub({ demo_week_sent: ['B1', 'B7'] }))).toEqual([]);
    });

    it('cancelling stops the check-in and the plan reminder, not the live messages', () => {
        const left = sub({ state: 'cancelled', cancel_requested_at: ist('2026-11-03', '10:00'), demo_week_sent: ['B1'] });
        expect(due(ist('2026-11-06', '18:00'), left)).toEqual(['B4']);
        expect(due(ist('2026-11-07', '11:00'), left)).toEqual([]);
    });

    it('STOP blocks the promotional ones only', () => {
        const optedOut = { optedOut: true, inQuietHours: false };
        expect(due(ist('2026-11-06', '18:00'), sub({ demo_week_sent: ['B1'] }), optedOut)).toEqual(['B4']);
    });

    it('B8 only while the first debit is still ahead', () => {
        const s = sub({ demo_week_sent: ['B1', 'B4', 'B5', 'B7'], start_at: ist('2026-11-07', '10:00') });
        expect(due(ist('2026-11-07', '11:00'), s)).toEqual([]);
    });
});

describe('message bodies', () => {
    const s = byKey(demoWeekSchedule(ist('2026-11-02', '14:00')));
    const sub = { start_at: ist('2026-11-09', '14:00'), recurring_amount_paise: 100000 };

    it('match each template\'s variables', () => {
        expect(demoWeekBodyValues(s.B1, 'Priya', sub)).toEqual(['Priya', '10 AM', 'https://youtube.com/playlist?list=QA']);
        expect(demoWeekBodyValues(s.B4, 'Priya', sub)).toEqual(['Priya', '10 AM', 'https://app.pregnancy101.in/student/extra-class']);
        expect(demoWeekBodyValues(s.B5, 'Priya', sub)).toEqual(['Priya', '10 AM', 'https://app.pregnancy101.in/student/extra-class']);
        expect(demoWeekBodyValues(s.B7, 'Priya', sub)).toEqual(['Priya']);
        expect(demoWeekBodyValues(s.B8, 'Priya', sub)).toEqual(['Priya', '9 November', '₹1,000']);
    });

    it('B8 without a start date or price is not sent half-filled', () => {
        expect(demoWeekBodyValues(s.B8, 'Priya', { start_at: null, recurring_amount_paise: 100000 })).toBeNull();
    });
});
