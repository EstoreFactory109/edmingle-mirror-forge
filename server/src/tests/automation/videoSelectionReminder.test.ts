import { describe, test, expect, beforeEach, vi } from 'vitest';

const h = vi.hoisted(() => ({
    sectionFind: vi.fn(),
    curriculumFind: vi.fn(),
    enrollFind: vi.fn(),
    send: vi.fn(),
    isEnabled: vi.fn(),
}));

vi.mock('@/utils/logger', () => ({
    default: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));
vi.mock('@/models/Curriculum/curriculum_sections.model', () => ({ default: { find: h.sectionFind } }));
vi.mock('@/models/Curriculum/curriculum.model', () => ({ default: { find: h.curriculumFind } }));
vi.mock('@/models/EnrollmentAndStudentManagement/enrollments.model', () => ({ default: { find: h.enrollFind } }));
vi.mock('@/models/Profile/profile.model', () => ({ default: {} }));
vi.mock('@/services/Msg91/sendMsg91Otp.service', () => ({ sendMsg91WaTemplate: h.send }));
vi.mock('@/services/AutomationControl/automationControl.service', () => ({ isAutomationEnabled: h.isEnabled }));
// NOTE: isEnrollmentExpired is intentionally NOT mocked — we drive it with real expire_date values.

import { env } from '@/config/configurations';
import { VideoSelectionReminderAutomationService } from '@/services/BackgroundAutomation/videoSelectionReminderAutomation.service';

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
// The automation targets sections whose start day is TOMORROW.
const tomorrowDay = (() => {
    const t = new Date();
    t.setDate(t.getDate() + 1);
    return DAYS[t.getDay()];
})();
const daysFromNow = (n: number) => {
    const d = new Date();
    d.setDate(d.getDate() + n);
    return d;
};

const selectLean = (rows: any[]) => ({ select: () => ({ lean: () => Promise.resolve(rows) }) });
const populateLean = (rows: any[]) => ({ populate: () => ({ lean: () => Promise.resolve(rows) }) });

const svc = VideoSelectionReminderAutomationService.getInstance();

describe('VideoSelectionReminderAutomationService.checkAndSend', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        h.isEnabled.mockResolvedValue(true);
        h.send.mockResolvedValue({ success: true });
        // Reset the in-memory per-day dedup.
        (svc as any).sentToday.clear();
        (svc as any).sentTodayDate = '';
        // Defaults: one matching section -> one course -> one active student.
        h.sectionFind.mockReturnValue(selectLean([{ _id: 'sec1', curriculum_id: 'cur1' }]));
        h.curriculumFind.mockReturnValue(selectLean([{ _id: 'cur1', course_id: 'course1' }]));
        h.enrollFind.mockReturnValue(
            populateLean([{ _id: 'e1', student_id: { _id: 'stu1', first_name: 'Asha', phone: '+91999' }, expire_date: daysFromNow(30) }])
        );
    });

    test("targets sections whose start day is TOMORROW and reminds active students", async () => {
        await svc.checkAndSend();

        // Section query targets tomorrow's start day + the automatic_suggestions/days config.
        const filter = h.sectionFind.mock.calls[0][0];
        expect(filter).toMatchObject({
            automation: true,
            automation_type: 'automatic_suggestions',
            automation_period: 'days',
            automation_start_day: tomorrowDay,
        });

        expect(h.send).toHaveBeenCalledTimes(1);
        const [phone, template, payload] = h.send.mock.calls[0];
        expect(phone).toBe('+91999');
        expect(template).toBe(env.msg91WaVideoSelectionTemplate);
        expect(payload.bodyValues[0]).toBe('Asha');
        expect(payload.buttonValue).toBe('course1');
    });

    test('does not message students whose access has expired', async () => {
        h.enrollFind.mockReturnValue(
            populateLean([{ _id: 'e1', student_id: { _id: 'stu1', first_name: 'Asha', phone: '+91999' }, expire_date: daysFromNow(-2) }])
        );
        await svc.checkAndSend();
        expect(h.send).not.toHaveBeenCalled();
    });

    test('skips students without a phone', async () => {
        h.enrollFind.mockReturnValue(
            populateLean([{ _id: 'e1', student_id: { _id: 'stu1', first_name: 'NoPhone', phone: '' }, expire_date: daysFromNow(30) }])
        );
        await svc.checkAndSend();
        expect(h.send).not.toHaveBeenCalled();
    });

    test('does nothing when no automatic_suggestions section starts tomorrow', async () => {
        h.sectionFind.mockReturnValue(selectLean([]));
        await svc.checkAndSend();
        expect(h.curriculumFind).not.toHaveBeenCalled();
        expect(h.enrollFind).not.toHaveBeenCalled();
        expect(h.send).not.toHaveBeenCalled();
    });

    test('does not send the same student twice in one day (dedup)', async () => {
        await svc.checkAndSend();
        await svc.checkAndSend();
        expect(h.send).toHaveBeenCalledTimes(1);
    });

    test('does nothing when the automation is disabled', async () => {
        h.isEnabled.mockResolvedValue(false);
        await svc.checkAndSend();
        expect(h.sectionFind).not.toHaveBeenCalled();
        expect(h.send).not.toHaveBeenCalled();
    });
});
