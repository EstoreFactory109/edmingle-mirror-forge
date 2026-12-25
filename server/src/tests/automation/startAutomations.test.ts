import { describe, test, expect, beforeEach, vi } from 'vitest';

// Build a fake singleton service for each module: getInstance() always returns
// the same stub instance, and the start method is a spy we can assert on.
const mocks = vi.hoisted(() => {
    const make = (method: string) => {
        const fn = vi.fn();
        const instance: Record<string, unknown> = { [method]: fn };
        return { getInstance: () => instance, fn, method };
    };
    return {
        zoom: make('startAutomation'),
        material: make('startCleanup'), // note: this one is startCleanup, not startAutomation
        enrollment: make('startAutomation'),
        subBatch: make('startAutomation'),
        extraClass: make('startAutomation'),
        demo: make('startAutomation'),
        batch: make('startAutomation'),
        whatsappLog: make('startAutomation'),
        pregnancy: make('startAutomation'),
        postDue: make('startAutomation'),
        trial: make('startAutomation'),
        renewalExpired: make('startAutomation'),
        videoSelection: make('startAutomation'),
        webinarSchedule: make('startAutomation'),
        dailyVideo: make('startAutomation'),
    };
});

vi.mock('@/utils/logger', () => ({
    default: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));

// The boot-time Meta token check would otherwise call graph.facebook.com
// whenever a token happens to be in the environment.
vi.mock('@/services/Tracking/metaCapi.service', () => ({
    checkMetaCapiAccess: vi.fn().mockResolvedValue('not_configured'),
}));

vi.mock('@/services/BackgroundAutomation/zoomAutomations.service', () => ({
    ZoomAutomationService: { getInstance: mocks.zoom.getInstance },
}));
vi.mock('@/services/BackgroundAutomation/materialAutomationCleanup.service', () => ({
    MaterialAutomationCleanupService: { getInstance: mocks.material.getInstance },
}));
vi.mock('@/services/BackgroundAutomation/enrollmentExpirationAutomation.service', () => ({
    EnrollmentExpirationAutomationService: { getInstance: mocks.enrollment.getInstance },
}));
vi.mock('@/services/BackgroundAutomation/subBatchReminderAutomation.service', () => ({
    SubBatchReminderAutomationService: { getInstance: mocks.subBatch.getInstance },
}));
vi.mock('@/services/BackgroundAutomation/extraClassZoomAutomation.service', () => ({
    ExtraClassZoomAutomationService: { getInstance: mocks.extraClass.getInstance },
}));
vi.mock('@/services/BackgroundAutomation/demoClassReminderAutomation.service', () => ({
    DemoClassReminderAutomationService: { getInstance: mocks.demo.getInstance },
}));
vi.mock('@/services/BackgroundAutomation/batchReminderAutomation.service', () => ({
    BatchReminderAutomationService: { getInstance: mocks.batch.getInstance },
}));
vi.mock('@/services/BackgroundAutomation/whatsappLogCleanup.service', () => ({
    WhatsappLogCleanupService: { getInstance: mocks.whatsappLog.getInstance },
}));
vi.mock('@/services/BackgroundAutomation/pregnancyRoutineAutomation.service', () => ({
    PregnancyRoutineAutomationService: { getInstance: mocks.pregnancy.getInstance },
}));
vi.mock('@/services/BackgroundAutomation/postDueEnrollAutomation.service', () => ({
    PostDueEnrollAutomationService: { getInstance: mocks.postDue.getInstance },
}));
vi.mock('@/services/BackgroundAutomation/trialReminderAutomation.service', () => ({
    TrialReminderAutomationService: { getInstance: mocks.trial.getInstance },
}));
vi.mock('@/services/BackgroundAutomation/renewalExpiredReminderAutomation.service', () => ({
    RenewalExpiredReminderAutomationService: { getInstance: mocks.renewalExpired.getInstance },
}));
vi.mock('@/services/BackgroundAutomation/videoSelectionReminderAutomation.service', () => ({
    VideoSelectionReminderAutomationService: { getInstance: mocks.videoSelection.getInstance },
}));
vi.mock('@/services/BackgroundAutomation/webinarScheduleAutomation.service', () => ({
    WebinarScheduleAutomationService: { getInstance: mocks.webinarSchedule.getInstance },
}));
vi.mock('@/services/BackgroundAutomation/dailyVideoReminderAutomation.service', () => ({
    DailyVideoReminderAutomationService: { getInstance: mocks.dailyVideo.getInstance },
}));

import { startAllAutomations } from '@/bootstrap/startAutomations';

const allSpies = Object.values(mocks).map(m => m.fn);

describe('startAllAutomations (worker bootstrap)', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    test('starts all 15 mocked automations exactly once', () => {
        startAllAutomations();

        expect(allSpies).toHaveLength(15);
        for (const spy of allSpies) {
            expect(spy).toHaveBeenCalledTimes(1);
        }
    });

    test('uses startCleanup (not startAutomation) for the material cleanup service', () => {
        // Guards against the bootstrap accidentally calling the wrong method name.
        expect(mocks.material.method).toBe('startCleanup');
        startAllAutomations();
        expect(mocks.material.fn).toHaveBeenCalledTimes(1);
    });

    test('is resilient: one failing automation does not stop the others', () => {
        // The Zoom service throws on start...
        mocks.zoom.fn.mockImplementation(() => {
            throw new Error('zoom boom');
        });

        // ...the bootstrap must NOT throw.
        expect(() => startAllAutomations()).not.toThrow();

        // ...and every other automation still got started.
        for (const m of Object.values(mocks)) {
            expect(m.fn).toHaveBeenCalledTimes(1);
        }
    });
});
