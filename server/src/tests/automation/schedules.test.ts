import { describe, test, expect, beforeEach, vi } from 'vitest';

// --- Capture every cron registration without actually scheduling anything ----
const cronStore = vi.hoisted(() => ({
    scheduled: [] as Array<{ expr: string; opts: any }>,
}));

vi.mock('node-cron', () => {
    const schedule = (expr: string, _cb: any, opts?: any) => {
        cronStore.scheduled.push({ expr, opts });
        return { stop: () => {}, destroy: () => {}, start: () => {} };
    };
    const getTasks = () => new Map();
    return { default: { schedule, getTasks }, schedule, getTasks };
});

// Spy on the logger so we can assert the "already running" guard fires.
const loggerMock = vi.hoisted(() => ({
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
}));
vi.mock('@/utils/logger', () => ({ default: loggerMock }));

import { ZoomAutomationService } from '@/services/BackgroundAutomation/zoomAutomations.service';
import { MaterialAutomationCleanupService } from '@/services/BackgroundAutomation/materialAutomationCleanup.service';
import { EnrollmentExpirationAutomationService } from '@/services/BackgroundAutomation/enrollmentExpirationAutomation.service';
import { SubBatchReminderAutomationService } from '@/services/BackgroundAutomation/subBatchReminderAutomation.service';
import { ExtraClassZoomAutomationService } from '@/services/BackgroundAutomation/extraClassZoomAutomation.service';
import { DemoClassReminderAutomationService } from '@/services/BackgroundAutomation/demoClassReminderAutomation.service';
import { BatchReminderAutomationService } from '@/services/BackgroundAutomation/batchReminderAutomation.service';
import { WhatsappLogCleanupService } from '@/services/BackgroundAutomation/whatsappLogCleanup.service';
import { PregnancyRoutineAutomationService } from '@/services/BackgroundAutomation/pregnancyRoutineAutomation.service';
import { PostDueEnrollAutomationService } from '@/services/BackgroundAutomation/postDueEnrollAutomation.service';
import { TrialReminderAutomationService } from '@/services/BackgroundAutomation/trialReminderAutomation.service';
import { RenewalExpiredReminderAutomationService } from '@/services/BackgroundAutomation/renewalExpiredReminderAutomation.service';
import { VideoSelectionReminderAutomationService } from '@/services/BackgroundAutomation/videoSelectionReminderAutomation.service';
import { WebinarScheduleAutomationService } from '@/services/BackgroundAutomation/webinarScheduleAutomation.service';
import { DailyVideoReminderAutomationService } from '@/services/BackgroundAutomation/dailyVideoReminderAutomation.service';

const IST = 'Asia/Kolkata';

// Expected cron registrations per service. `tz` undefined = no options object
// (server-local time). Source of truth for the schedules; if anyone changes a
// cron string in a service, the matching test here fails loudly.
const SERVICES: Array<{
    name: string;
    getInstance: () => any;
    startMethod: string;
    expected: Array<{ expr: string; tz?: string }>;
}> = [
    {
        name: 'ZoomAutomationService',
        getInstance: () => ZoomAutomationService.getInstance(),
        startMethod: 'startAutomation',
        expected: [
            { expr: '*/15 * * * *' },
            { expr: '*/30 * * * *' },
            { expr: '0 23 * * *' },
        ],
    },
    {
        name: 'MaterialAutomationCleanupService',
        getInstance: () => MaterialAutomationCleanupService.getInstance(),
        startMethod: 'startCleanup',
        expected: [{ expr: '0 0 * * *' }],
    },
    {
        name: 'EnrollmentExpirationAutomationService',
        getInstance: () => EnrollmentExpirationAutomationService.getInstance(),
        startMethod: 'startAutomation',
        expected: [{ expr: '0 2 * * *' }, { expr: '0 10 * * *', tz: IST }],
    },
    {
        name: 'SubBatchReminderAutomationService',
        getInstance: () => SubBatchReminderAutomationService.getInstance(),
        startMethod: 'startAutomation',
        expected: [{ expr: '*/15 * * * *' }, { expr: '0 0 * * *', tz: IST }],
    },
    {
        name: 'ExtraClassZoomAutomationService',
        getInstance: () => ExtraClassZoomAutomationService.getInstance(),
        startMethod: 'startAutomation',
        expected: [
            { expr: '*/15 * * * *' },
            { expr: '*/30 * * * *' },
            { expr: '0 23 * * *' },
            { expr: '0 0 * * *', tz: IST },
        ],
    },
    {
        name: 'DemoClassReminderAutomationService',
        getInstance: () => DemoClassReminderAutomationService.getInstance(),
        startMethod: 'startAutomation',
        expected: [
            { expr: '30 18 * * 4', tz: IST },
            { expr: '45 18 * * 4', tz: IST },
        ],
    },
    {
        name: 'BatchReminderAutomationService',
        getInstance: () => BatchReminderAutomationService.getInstance(),
        startMethod: 'startAutomation',
        expected: [{ expr: '*/5 * * * *' }],
    },
    {
        name: 'WhatsappLogCleanupService',
        getInstance: () => WhatsappLogCleanupService.getInstance(),
        startMethod: 'startAutomation',
        expected: [{ expr: '0 3 * * *', tz: IST }],
    },
    {
        name: 'PregnancyRoutineAutomationService',
        getInstance: () => PregnancyRoutineAutomationService.getInstance(),
        startMethod: 'startAutomation',
        expected: [{ expr: '0 9 * * *', tz: IST }],
    },
    {
        name: 'PostDueEnrollAutomationService',
        getInstance: () => PostDueEnrollAutomationService.getInstance(),
        startMethod: 'startAutomation',
        expected: [{ expr: '0 9 * * *', tz: IST }],
    },
    {
        name: 'TrialReminderAutomationService',
        getInstance: () => TrialReminderAutomationService.getInstance(),
        startMethod: 'startAutomation',
        expected: [{ expr: '0 * * * *' }],
    },
    {
        name: 'RenewalExpiredReminderAutomationService',
        getInstance: () => RenewalExpiredReminderAutomationService.getInstance(),
        startMethod: 'startAutomation',
        expected: [{ expr: '0 10 * * *', tz: IST }],
    },
    {
        name: 'VideoSelectionReminderAutomationService',
        getInstance: () => VideoSelectionReminderAutomationService.getInstance(),
        startMethod: 'startAutomation',
        expected: [{ expr: '0 7 * * *', tz: IST }],
    },
    {
        name: 'WebinarScheduleAutomationService',
        getInstance: () => WebinarScheduleAutomationService.getInstance(),
        startMethod: 'startAutomation',
        expected: [{ expr: '*/15 * * * *', tz: IST }],
    },
    {
        name: 'DailyVideoReminderAutomationService',
        getInstance: () => DailyVideoReminderAutomationService.getInstance(),
        startMethod: 'startAutomation',
        expected: [{ expr: '*/15 7-11 * * *', tz: IST }],
    },
];

const key = (s: { expr: string; opts?: any; tz?: string }) =>
    `${s.expr}|${(s as any).opts?.timezone ?? (s as any).tz ?? ''}`;

describe('Automation lifecycle + cron schedules', () => {
    beforeEach(() => {
        cronStore.scheduled.length = 0;
        loggerMock.warn.mockClear();
    });

    test('all 15 automations are covered', () => {
        expect(SERVICES).toHaveLength(15);
    });

    for (const svc of SERVICES) {
        describe(svc.name, () => {
            test('getInstance returns a singleton', () => {
                expect(svc.getInstance()).toBe(svc.getInstance());
            });

            test('registers exactly the expected cron schedules', () => {
                const instance = svc.getInstance();
                instance[svc.startMethod]();

                const got = cronStore.scheduled
                    .map(s => key({ expr: s.expr, opts: s.opts }))
                    .sort();
                const want = svc.expected.map(e => key(e)).sort();

                expect(got).toEqual(want);
            });

            test('double-start is a no-op (no duplicate schedules)', () => {
                const instance = svc.getInstance();
                // First start happened in the previous test for this singleton;
                // ensure it is started, then snapshot and start again.
                instance[svc.startMethod]();
                const countAfterFirst = cronStore.scheduled.length;

                loggerMock.warn.mockClear();
                instance[svc.startMethod]();

                // No new cron jobs registered on the second call.
                expect(cronStore.scheduled.length).toBe(countAfterFirst);
                // And it warned that it was already running.
                expect(loggerMock.warn).toHaveBeenCalled();
            });
        });
    }
});
