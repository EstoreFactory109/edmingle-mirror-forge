import { describe, test, expect, beforeEach, vi } from 'vitest';

const h = vi.hoisted(() => ({
    find: vi.fn(),
    exists: vi.fn(),
    updateOne: vi.fn(),
    send: vi.fn(),
    isEnabled: vi.fn(),
}));

vi.mock('@/utils/logger', () => ({
    default: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));
vi.mock('@/models/EnrollmentAndStudentManagement/enrollments.model', () => ({
    default: { find: h.find, exists: h.exists, updateOne: h.updateOne },
}));
vi.mock('@/models/Profile/profile.model', () => ({ default: {} }));
vi.mock('@/services/Msg91/sendMsg91Otp.service', () => ({ sendMsg91WaTemplate: h.send }));
vi.mock('@/services/AutomationControl/automationControl.service', () => ({ isAutomationEnabled: h.isEnabled }));

import { env } from '@/config/configurations';
import { RenewalExpiredReminderAutomationService } from '@/services/BackgroundAutomation/renewalExpiredReminderAutomation.service';

const populateLean = (rows: any[]) => ({ populate: () => ({ lean: () => Promise.resolve(rows) }) });
const enrollment = (over: Record<string, any> = {}) => ({
    _id: 'e1',
    course_id: 'course1',
    student_id: { first_name: 'Asha', phone: '+91999' },
    ...over,
});

const svc = RenewalExpiredReminderAutomationService.getInstance();

describe('RenewalExpiredReminderAutomationService.checkAndSend', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        h.isEnabled.mockResolvedValue(true);
        h.exists.mockResolvedValue(null); // not renewed by default
        h.send.mockResolvedValue({ success: true });
        h.updateOne.mockResolvedValue({});
        // Default: every stage query returns nothing unless a test overrides.
        h.find.mockReturnValue(populateLean([]));
    });

    test("sends the '1d' reminder for an enrollment that expired yesterday and records it", async () => {
        // Stage order is 1d, 3d, 7d → first find() call is the 1d window.
        h.find
            .mockReturnValueOnce(populateLean([enrollment()]))
            .mockReturnValueOnce(populateLean([]))
            .mockReturnValueOnce(populateLean([]));

        await svc.checkAndSend();

        expect(h.send).toHaveBeenCalledTimes(1);
        const [phone, template, payload] = h.send.mock.calls[0];
        expect(phone).toBe('+91999');
        expect(template).toBe(env.msg91WaRenewalExpiredTemplate);
        expect(payload.bodyValues[0]).toBe('Asha');
        expect(payload.bodyValues[1].toLowerCase()).toContain('yesterday');
        // Button is a STATIC enrolled-courses link in the template, so no button variable is sent.
        expect(payload.buttonValue).toBeUndefined();
        expect(h.updateOne).toHaveBeenCalledWith(
            { _id: 'e1' },
            { $addToSet: { renewal_expired_reminders_sent: '1d' } }
        );
    });

    test('the per-stage query only targets paid, non-trial, not-yet-reminded enrollments', async () => {
        await svc.checkAndSend();

        // Three stage queries (1d, 3d, 7d).
        expect(h.find).toHaveBeenCalledTimes(3);
        const stageKeys = h.find.mock.calls.map(c => c[0].renewal_expired_reminders_sent.$ne);
        expect(stageKeys).toEqual(['1d', '3d', '7d']);

        const filter = h.find.mock.calls[0][0];
        expect(filter.is_trial).toEqual({ $ne: true });
        expect(filter.payment_status).toEqual({ $ne: 'unpaid' });
        expect(filter.expire_date).toHaveProperty('$gte');
        expect(filter.expire_date).toHaveProperty('$lt');
    });

    test("uses the right line/key for the 3d and 7d stages", async () => {
        h.find
            .mockReturnValueOnce(populateLean([])) // 1d
            .mockReturnValueOnce(populateLean([enrollment({ _id: 'e3d' })])) // 3d
            .mockReturnValueOnce(populateLean([enrollment({ _id: 'e7d' })])); // 7d

        await svc.checkAndSend();

        const sentKeys = h.updateOne.mock.calls.map(c => c[1].$addToSet.renewal_expired_reminders_sent);
        expect(sentKeys).toContain('3d');
        expect(sentKeys).toContain('7d');

        const lines = h.send.mock.calls.map(c => c[2].bodyValues[1].toLowerCase());
        expect(lines.some(l => l.includes('3 days'))).toBe(true);
        expect(lines.some(l => l.includes('week'))).toBe(true);
    });

    test('skips students who have already renewed the course', async () => {
        h.find
            .mockReturnValueOnce(populateLean([enrollment()]))
            .mockReturnValueOnce(populateLean([]))
            .mockReturnValueOnce(populateLean([]));
        h.exists.mockResolvedValue({ _id: 'newActiveEnrollment' }); // renewed

        await svc.checkAndSend();

        expect(h.send).not.toHaveBeenCalled();
        expect(h.updateOne).not.toHaveBeenCalled();
    });

    test('skips enrollments whose student has no phone', async () => {
        h.find
            .mockReturnValueOnce(populateLean([enrollment({ student_id: { first_name: 'NoPhone', phone: '' } })]))
            .mockReturnValueOnce(populateLean([]))
            .mockReturnValueOnce(populateLean([]));

        await svc.checkAndSend();
        expect(h.send).not.toHaveBeenCalled();
    });

    test('does not record the stage when the send fails (so it retries next run)', async () => {
        h.find
            .mockReturnValueOnce(populateLean([enrollment()]))
            .mockReturnValueOnce(populateLean([]))
            .mockReturnValueOnce(populateLean([]));
        h.send.mockResolvedValue({ success: false, message: 'MSG91 down' });

        await svc.checkAndSend();

        expect(h.send).toHaveBeenCalledTimes(1);
        expect(h.updateOne).not.toHaveBeenCalled();
    });

    test('does nothing when the automation is disabled', async () => {
        h.isEnabled.mockResolvedValue(false);
        await svc.checkAndSend();
        expect(h.find).not.toHaveBeenCalled();
        expect(h.send).not.toHaveBeenCalled();
    });
});
