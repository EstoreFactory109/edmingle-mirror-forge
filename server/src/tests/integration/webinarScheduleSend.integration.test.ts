import { describe, test, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';

/**
 * End-to-end integration test for the webinar link automation — ISOLATED.
 *
 * Runs the REAL WebinarScheduleAutomationService.checkAndSend() against an
 * ephemeral mongodb-memory-server, with only the MSG91 HTTP sender stubbed. So
 * the actual Mongo queries, the section -> curriculum -> course -> enrollment
 * resolution, the template/button selection and the persisted dedup writes are
 * all exercised, not just the pure helpers.
 *
 * What it pins:
 *  - a due material sends exactly one WhatsApp per active student, using the
 *    approved webinar template with the trailing URL segment as the button value
 *  - a second run sends nothing (dedup survives, which is what makes the
 *    15-minute cron safe)
 *  - an expired / inactive enrollment gets nothing
 *  - a material with no webinar_link never sends (the type-switch interlock)
 *  - a partial failure retries ONLY the student that failed
 */

let mongo: MongoMemoryServer;

let CurriculumSection: typeof import('@/models/Curriculum/curriculum_sections.model').default;
let CurriculumMaterial: typeof import('@/models/Curriculum/curriculum_materials.model').default;
let Curriculum: typeof import('@/models/Curriculum/curriculum.model').default;
let Enrollment: typeof import('@/models/EnrollmentAndStudentManagement/enrollments.model').default;
let Profile: typeof import('@/models/Profile/profile.model').default;
let service: any;

// The MSG91 transport is the only thing stubbed.
const sendMock = vi.hoisted(() => vi.fn());

vi.mock('@/services/Msg91/sendMsg91Otp.service', () => ({
    sendMsg91WaTemplate: sendMock,
}));

// Belt and braces. Expiring links are already inert here (LINK_EXPIRY_ENABLED is
// never set below), but this file otherwise runs the real service graph, so
// stubbing the mint keeps this test about the send path only.
const mintMock = vi.hoisted(() => vi.fn(async () => new Map()));

vi.mock('@/services/WebinarLink/webinarLink.service', () => ({
    isLinkExpiryConfigured: () => false,
    mintForRecipients: mintMock,
}));

const okSend = () => ({ success: true, status: 200, message: 'sent', data: {} });
const failSend = () => ({ success: false, status: 500, message: 'nope', data: null });

const LINK = 'https://event.webinarjam.com/k50r1k/register/abc123';

/**
 * The clock is pinned to midday IST.
 *
 * WebinarScheduleAutomationService refuses to send before DEFAULT_SEND_HOUR_IST
 * (08:00), so against the real clock these tests only pass between 08:00 and
 * midnight IST — they failed every night, and because `pnpm test` gates the
 * deploy workflow, an overnight push could not ship.
 */
const FIXED_NOW = (() => {
    const d = new Date();
    d.setUTCHours(6, 30, 0, 0); // 12:00 IST
    return d;
})();

const TODAY_IST_WEEKDAY = FIXED_NOW
    .toLocaleString('en-US', { timeZone: 'Asia/Kolkata', weekday: 'long' })
    .toLowerCase();

const objectId = () => new mongoose.Types.ObjectId();

let courseId: mongoose.Types.ObjectId;
let sectionId: mongoose.Types.ObjectId;
let studentA: mongoose.Types.ObjectId;
let studentB: mongoose.Types.ObjectId;

beforeAll(async () => {
    process.env.MSG91_AUTH_KEY = 'test-key';
    process.env.MSG91_WA_INTEGRATED_NUMBER = '15559683388';
    process.env.MSG91_WA_WEBINAR_TEMPLATE = 'webinar_remainder';
    process.env.MSG91_WA_WEBINAR_BUTTON_BASE_URL = 'https://event.webinarjam.com/k50r1k/register';

    mongo = await MongoMemoryServer.create();
    await mongoose.connect(mongo.getUri());

    CurriculumSection = (await import('@/models/Curriculum/curriculum_sections.model')).default;
    CurriculumMaterial = (await import('@/models/Curriculum/curriculum_materials.model')).default;
    Curriculum = (await import('@/models/Curriculum/curriculum.model')).default;
    Enrollment = (await import('@/models/EnrollmentAndStudentManagement/enrollments.model')).default;
    Profile = (await import('@/models/Profile/profile.model')).default;

    const mod = await import('@/services/BackgroundAutomation/webinarScheduleAutomation.service');
    service = mod.WebinarScheduleAutomationService.getInstance();

    // Only Date is faked; timers stay real so async Mongo work still settles.
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(FIXED_NOW);
}, 120000);

afterAll(async () => {
    vi.useRealTimers();
    await mongoose.disconnect();
    await mongo?.stop();
});

/** Rebuild a clean course + curriculum + webinar section + two enrolled students. */
const seed = async () => {
    await Promise.all([
        CurriculumSection.deleteMany({}),
        CurriculumMaterial.deleteMany({}),
        Curriculum.deleteMany({}),
        Enrollment.deleteMany({}),
        Profile.deleteMany({}),
    ]);

    courseId = objectId();
    const curriculumId = objectId();
    sectionId = objectId();

    await Curriculum.create({
        _id: curriculumId,
        course_id: courseId,
        name: 'Main curriculum',
        sections: [sectionId],
        sections_count: 1,
    });

    await CurriculumSection.create({
        _id: sectionId,
        curriculum_id: curriculumId,
        name: 'Live webinars',
        section_order: 1,
        is_prerequisite: false,
        automation: true,
        automation_type: 'webinar_schedules_for_students',
    });

    studentA = objectId();
    studentB = objectId();

    await Profile.create([
        { _id: studentA, first_name: 'Asha', last_name: 'Kumari', email: 'a@example.com', phone: '919000000001', password: 'test-password', role: 'student', verified: true },
        { _id: studentB, first_name: 'Bina', last_name: 'Rathi', email: 'b@example.com', phone: '919000000002', password: 'test-password', role: 'student', verified: true },
    ]);

    await Enrollment.create([
        { student_id: studentA, course_id: courseId, status: 'active', payment_status: 'paid' },
        { student_id: studentB, course_id: courseId, status: 'active', payment_status: 'paid' },
    ]);
};

/** A material scheduled to send today (day-wise, so it is due regardless of run date). */
const dueMaterial = (overrides: Record<string, unknown> = {}) =>
    CurriculumMaterial.create({
        section_id: sectionId,
        title: 'Week 1 webinar',
        type: 'other',
        material_order: 1,
        is_required: false,
        webinar_link: LINK,
        webinar_link_mode: 'single',
        webinar_schedule_type: 'day',
        webinar_schedule_days: [TODAY_IST_WEEKDAY],
        ...overrides,
    });

beforeEach(async () => {
    sendMock.mockReset();
    sendMock.mockResolvedValue(okSend());
    await seed();
});

describe('webinar link automation (real DB, stubbed MSG91)', () => {
    test('sends the approved webinar template once per active student', async () => {
        await dueMaterial();

        await service.checkAndSend();

        expect(sendMock).toHaveBeenCalledTimes(2);

        // Approved template + trailing URL segment as the button value, no body vars.
        for (const call of sendMock.mock.calls) {
            const [, template, options] = call as any[];
            expect(template).toBe('webinar_remainder');
            expect(options).toEqual({ buttonValue: 'abc123' });
        }

        const phones = sendMock.mock.calls.map((c: any[]) => c[0]).sort();
        expect(phones).toEqual(['919000000001', '919000000002']);
    });

    test('records dedup state so a second run sends nothing', async () => {
        await dueMaterial();

        await service.checkAndSend();
        expect(sendMock).toHaveBeenCalledTimes(2);

        const afterFirst = await CurriculumMaterial.findOne({ section_id: sectionId }).lean() as any;
        expect(afterFirst.webinar_sent_date).toBeTypeOf('number');
        expect(afterFirst.webinar_sent_student_ids).toHaveLength(2);

        sendMock.mockClear();
        await service.checkAndSend();
        expect(sendMock).not.toHaveBeenCalled();
    });

    test('never sends a material that has no webinar_link', async () => {
        // The type-switch interlock: scheduled, but no link to send.
        await dueMaterial({ webinar_link: undefined });

        await service.checkAndSend();

        expect(sendMock).not.toHaveBeenCalled();
    });

    test('skips a material scheduled for a different weekday', async () => {
        const otherDay = TODAY_IST_WEEKDAY === 'monday' ? 'tuesday' : 'monday';
        await dueMaterial({ webinar_schedule_days: [otherDay] });

        await service.checkAndSend();

        expect(sendMock).not.toHaveBeenCalled();
    });

    test('skips inactive and expired enrollments', async () => {
        await dueMaterial();
        await Enrollment.updateOne({ student_id: studentA }, { $set: { status: 'inactive' } });
        // Expired yesterday.
        const yesterday = new Date();
        yesterday.setDate(yesterday.getDate() - 1);
        await Enrollment.updateOne({ student_id: studentB }, { $set: { expire_date: yesterday } });

        await service.checkAndSend();

        expect(sendMock).not.toHaveBeenCalled();
    });

    test('a partial failure retries only the student that failed', async () => {
        await dueMaterial();

        // studentB's number fails on the first pass.
        sendMock.mockImplementation((phone: string) =>
            Promise.resolve(phone === '919000000002' ? failSend() : okSend())
        );

        await service.checkAndSend();
        expect(sendMock).toHaveBeenCalledTimes(2);

        const afterFirst = await CurriculumMaterial.findOne({ section_id: sectionId }).lean() as any;
        expect(afterFirst.webinar_sent_student_ids.map(String)).toEqual([String(studentA)]);

        // Now everything succeeds: only the previously-failed student is retried.
        sendMock.mockClear();
        sendMock.mockResolvedValue(okSend());

        await service.checkAndSend();

        expect(sendMock).toHaveBeenCalledTimes(1);
        expect(sendMock.mock.calls[0][0]).toBe('919000000002');

        const afterSecond = await CurriculumMaterial.findOne({ section_id: sectionId }).lean() as any;
        expect(afterSecond.webinar_sent_student_ids).toHaveLength(2);
    });

    test('does nothing when the automation is switched off in the control panel', async () => {
        await dueMaterial();

        // Go through setAutomationEnabled (what the admin endpoint calls) rather
        // than writing the doc directly — it invalidates the 15s enabled-map cache,
        // which is what makes the toggle take effect immediately in production.
        const { setAutomationEnabled } = await import('@/services/AutomationControl/automationControl.service');
        await setAutomationEnabled('webinar_link_schedules', false, 'test');

        await service.checkAndSend();
        expect(sendMock).not.toHaveBeenCalled();

        // Restore, so ordering with other tests in this file can't matter.
        await setAutomationEnabled('webinar_link_schedules', true, 'test');
    });
});
