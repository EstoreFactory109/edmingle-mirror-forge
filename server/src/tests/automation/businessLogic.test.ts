import { describe, test, expect, beforeEach, beforeAll, vi } from 'vitest';

// Shared mock handles (hoisted so the vi.mock factories can reference them).
const h = vi.hoisted(() => ({
    curriculumFind: vi.fn(),
    curriculumUpdate: vi.fn(),
    profileFind: vi.fn(),
    enrollFind: vi.fn(),
    enrollUpdateOne: vi.fn(),
    sendMsg91: vi.fn(),
    isEnabled: vi.fn(),
    cron: { scheduled: [] as Array<{ expr: string; cb: () => Promise<void> }> },
}));

vi.mock('node-cron', () => ({
    default: {
        schedule: (expr: string, cb: any) => {
            h.cron.scheduled.push({ expr, cb });
            return { stop: () => {}, destroy: () => {}, start: () => {} };
        },
        getTasks: () => new Map(),
    },
}));
vi.mock('@/utils/logger', () => ({
    default: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));
vi.mock('@/models/Curriculum/curriculum_sections.model', () => ({
    default: { find: h.curriculumFind, findByIdAndUpdate: h.curriculumUpdate },
}));
vi.mock('@/models/Profile/profile.model', () => ({
    default: { find: h.profileFind },
}));
vi.mock('@/models/EnrollmentAndStudentManagement/enrollments.model', () => ({
    default: { find: h.enrollFind, updateOne: h.enrollUpdateOne },
}));
vi.mock('@/services/Msg91/sendMsg91Otp.service', () => ({
    sendMsg91WaTemplate: h.sendMsg91,
}));
vi.mock('@/services/AutomationControl/automationControl.service', () => ({
    isAutomationEnabled: h.isEnabled,
}));

import { env } from '@/config/configurations';
import { MaterialAutomationCleanupService } from '@/services/BackgroundAutomation/materialAutomationCleanup.service';
import { PostDueEnrollAutomationService } from '@/services/BackgroundAutomation/postDueEnrollAutomation.service';
import { TrialReminderAutomationService } from '@/services/BackgroundAutomation/trialReminderAutomation.service';

// Helpers to build the query-chain shapes each service expects.
const selectLean = (rows: any[]) => ({ select: () => ({ lean: () => Promise.resolve(rows) }) });
const populateLean = (rows: any[]) => ({ populate: () => ({ lean: () => Promise.resolve(rows) }) });

beforeEach(() => {
    vi.clearAllMocks();
    h.sendMsg91.mockResolvedValue({ success: true });
    h.isEnabled.mockResolvedValue(true);
    h.curriculumUpdate.mockResolvedValue({});
    h.enrollUpdateOne.mockResolvedValue({});
});

// ---------------------------------------------------------------------------
describe('MaterialAutomationCleanupService.cleanup (curriculum)', () => {
    let materialCb: () => Promise<void>;

    beforeAll(() => {
        MaterialAutomationCleanupService.getInstance().startCleanup();
        materialCb = h.cron.scheduled.find(s => s.expr === '0 0 * * *')!.cb;
    });

    test('clears materialSelected for every expired section', async () => {
        h.curriculumFind.mockResolvedValue([
            { _id: 'sec1', name: 'Month 1' },
            { _id: 'sec2', name: 'Month 2' },
        ]);

        await materialCb();

        expect(h.curriculumUpdate).toHaveBeenCalledTimes(2);
        expect(h.curriculumUpdate).toHaveBeenCalledWith(
            'sec1',
            { $set: { materialSelected: [] } },
            { new: true }
        );
        // The query only targets expired automatic-suggestion sections.
        const filter = h.curriculumFind.mock.calls[0][0];
        expect(filter).toMatchObject({
            automation: true,
            automation_type: 'automatic_suggestions',
            automation_period: 'months',
        });
        expect(filter.automation_end_date).toHaveProperty('$lte');
    });

    test('does nothing when there are no expired sections', async () => {
        h.curriculumFind.mockResolvedValue([]);
        await materialCb();
        expect(h.curriculumUpdate).not.toHaveBeenCalled();
    });
});

// ---------------------------------------------------------------------------
describe('PostDueEnrollAutomationService.checkAndSend', () => {
    const svc = PostDueEnrollAutomationService.getInstance();

    beforeEach(() => {
        // Reset the in-memory per-day dedup set between tests.
        (svc as any).sentToday.clear();
        (svc as any).sentTodayDate = '';
    });

    const daysFromTodayMidnight = (deltaDays: number) => {
        const now = new Date();
        const mid = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        mid.setDate(mid.getDate() + deltaDays);
        return mid;
    };

    test('messages a student exactly 5 weeks (35 days) after their due date', async () => {
        h.profileFind.mockReturnValue(
            selectLean([
                { _id: 'p1', first_name: 'Asha', phone: '+91999', due_date: daysFromTodayMidnight(-35) },
                { _id: 'p2', first_name: 'Beena', phone: '+91888', due_date: daysFromTodayMidnight(-10) }, // not due yet
            ])
        );

        await svc.checkAndSend();

        expect(h.sendMsg91).toHaveBeenCalledTimes(1);
        const [phone, template, payload] = h.sendMsg91.mock.calls[0];
        expect(phone).toBe('+91999');
        expect(template).toBe(env.msg91WaPostDueTemplate);
        expect(payload).toEqual({
            bodyValues: ['Asha'],
            buttonValue: env.msg91WaPostDueCourseId,
        });
    });

    test('skips entirely when the automation is disabled', async () => {
        h.isEnabled.mockResolvedValue(false);
        await svc.checkAndSend();
        expect(h.profileFind).not.toHaveBeenCalled();
        expect(h.sendMsg91).not.toHaveBeenCalled();
    });

    test('does not send twice to the same student in one day (dedup)', async () => {
        h.profileFind.mockReturnValue(
            selectLean([{ _id: 'p1', first_name: 'Asha', phone: '+91999', due_date: daysFromTodayMidnight(-35) }])
        );

        await svc.checkAndSend();
        await svc.checkAndSend();

        expect(h.sendMsg91).toHaveBeenCalledTimes(1);
    });
});

// ---------------------------------------------------------------------------
describe('TrialReminderAutomationService.checkAndSend', () => {
    const svc = TrialReminderAutomationService.getInstance();

    const trial = (over: Record<string, any>) => ({
        _id: 't1',
        course_id: 'course1',
        trial_reminders_sent: [],
        student_id: { first_name: 'Asha', phone: '+91999' },
        ...over,
    });
    const hoursFromNow = (hrs: number) => new Date(Date.now() + hrs * 3600_000);

    test("sends the '3h' stage when <3 hours remain and records it", async () => {
        h.enrollFind.mockReturnValue(populateLean([trial({ expire_date: hoursFromNow(2) })]));

        await svc.checkAndSend();

        expect(h.sendMsg91).toHaveBeenCalledTimes(1);
        const [phone, template, payload] = h.sendMsg91.mock.calls[0];
        expect(phone).toBe('+91999');
        expect(template).toBe(env.msg91WaTrialTemplate);
        expect(payload.bodyValues[0]).toBe('Asha');
        expect(payload.bodyValues[1]).toContain('3 hours');
        expect(payload.buttonValue).toBe('course1');
        // Stage persisted so it won't resend.
        expect(h.enrollUpdateOne).toHaveBeenCalledWith(
            { _id: 't1' },
            { $addToSet: { trial_reminders_sent: '3h' } }
        );
    });

    test("picks 'day6' (~1 day) and 'day4' (~3 days) windows correctly", async () => {
        h.enrollFind.mockReturnValue(
            populateLean([
                trial({ _id: 'tA', expire_date: hoursFromNow(20) }), // <=24 -> day6
                trial({ _id: 'tB', expire_date: hoursFromNow(50) }), // <=72 -> day4
            ])
        );

        await svc.checkAndSend();

        const stagesSent = h.enrollUpdateOne.mock.calls.map(c => c[1].$addToSet.trial_reminders_sent);
        expect(stagesSent).toContain('day6');
        expect(stagesSent).toContain('day4');
    });

    test('does not resend a stage already in trial_reminders_sent', async () => {
        h.enrollFind.mockReturnValue(
            populateLean([trial({ expire_date: hoursFromNow(2), trial_reminders_sent: ['3h'] })])
        );

        await svc.checkAndSend();

        expect(h.sendMsg91).not.toHaveBeenCalled();
    });

    test('sends nothing when more than 3 days remain', async () => {
        h.enrollFind.mockReturnValue(populateLean([trial({ expire_date: hoursFromNow(100) })]));
        await svc.checkAndSend();
        expect(h.sendMsg91).not.toHaveBeenCalled();
    });
});
