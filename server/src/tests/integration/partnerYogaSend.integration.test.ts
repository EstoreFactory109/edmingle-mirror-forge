import { describe, test, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';

/**
 * Sunday Partner Yoga bonus end to end against a real Mongo, MSG91 stubbed.
 * `now` is passed explicitly so every case pins an exact IST moment.
 */

let mongo: MongoMemoryServer;
let Profile: any;
let Course: any;
let Batch: any;
let BatchSchedule: any;
let Enrollment: any;
let PartnerYogaSend: any;
let ShortLink: any;
let env: any;
let service: any;
let pickSundaySendMinutes: any;

const sendMock = vi.hoisted(() => vi.fn());
vi.mock('@/services/Msg91/sendMsg91Otp.service', () => ({ sendMsg91WaTemplate: sendMock }));

const ok = () => ({ success: true, status: 200, message: 'sent', data: {} });
const ist = (date: string, time: string) => new Date(`${date}T${time}:00+05:30`);
const SUN1 = '2026-11-01';
const SUN2 = '2026-11-08';
const SUN3 = '2026-11-15';
const MON = '2026-11-02';

const oid = () => new mongoose.Types.ObjectId();
let courseId: mongoose.Types.ObjectId;
let batchId: mongoose.Types.ObjectId;
let priya: mongoose.Types.ObjectId;

beforeAll(async () => {
    process.env.MSG91_WA_PARTNER_YOGA_1_TEMPLATE = 'yoga_routine_1';
    process.env.MSG91_WA_PARTNER_YOGA_2_TEMPLATE = 'yoga_routine_2';
    process.env.LINK_EXPIRY_ENABLED = 'true';
    process.env.LINK_BASE_URL = 'https://app.test';

    mongo = await MongoMemoryServer.create();
    await mongoose.connect(mongo.getUri());

    Profile = (await import('@/models/Profile/profile.model')).default;
    Course = (await import('@/models/Courses/course.model')).default;
    Batch = (await import('@/models/Courses/batches.model')).default;
    BatchSchedule = (await import('@/models/Courses/batch_schedules')).default;
    Enrollment = (await import('@/models/EnrollmentAndStudentManagement/enrollments.model')).default;
    PartnerYogaSend = (await import('@/models/AutomationControl/partnerYogaSend.model')).default;
    await PartnerYogaSend.init();
    ShortLink = (await import('@/models/ShortLink/shortLink.model')).default;
    env = (await import('@/config/configurations')).env;

    const mod = await import('@/services/BackgroundAutomation/partnerYogaAutomation.service');
    service = mod.PartnerYogaAutomationService.getInstance();
    pickSundaySendMinutes = mod.pickSundaySendMinutes;
}, 120000);

afterAll(async () => {
    await mongoose.disconnect();
    await mongo?.stop();
});

const addStudent = async (phone: string, name = 'Priya') => {
    const id = oid();
    await Profile.collection.insertOne({
        _id: id, first_name: name, phone, role: 'student',
        email: `${phone}@test.invalid`
    });
    return id;
};

const addCourse = async (enabled = true) => {
    const id = oid();
    await Course.collection.insertOne({ _id: id, title: 'Prenatal', partner_yoga_enabled: enabled });
    return id;
};

const addBatch = async (course: mongoose.Types.ObjectId, students: mongoose.Types.ObjectId[],
    slots: Array<[number, string]> = [[1, '19:00'], [3, '19:00'], [5, '19:00']]) => {
    const id = oid();
    await Batch.collection.insertOne({
        _id: id, course_id: course, title: 'Evening',
        start_date: new Date('2026-10-01T00:00:00+05:30'),
        end_date: new Date('2026-12-31T00:00:00+05:30'),
        students
    });
    for (const [day, time] of slots) {
        await BatchSchedule.collection.insertOne({ batch_id: id, day_of_week: day, start_time: time, end_time: '23:59' });
    }
    return id;
};

const enroll = (student: mongoose.Types.ObjectId, course: mongoose.Types.ObjectId, overrides: Record<string, unknown> = {}) =>
    Enrollment.collection.insertOne({
        student_id: student, course_id: course, status: 'active', payment_status: 'paid', is_trial: false,
        expire_date: new Date('2027-12-31T00:00:00+05:30'), ...overrides
    });

const routinesSent = () => sendMock.mock.calls.map((c: any[]) => c[1]);

beforeEach(async () => {
    sendMock.mockReset();
    sendMock.mockResolvedValue(ok());
    await Promise.all([Profile, Course, Batch, BatchSchedule, Enrollment, PartnerYogaSend, ShortLink]
        .map((m) => m.deleteMany({})));

    courseId = await addCourse(true);
    priya = await addStudent('919000000001');
    batchId = await addBatch(courseId, [priya]);
    await enroll(priya, courseId);
});

describe('when it fires', () => {
    test('nothing on a weekday, even at batch time', async () => {
        await service.checkAndSend(ist(MON, '19:00'));
        expect(sendMock).not.toHaveBeenCalled();
    });

    test('nothing on Sunday before the batch time', async () => {
        await service.checkAndSend(ist(SUN1, '18:55'));
        expect(sendMock).not.toHaveBeenCalled();
    });

    test('sends on Sunday at the batch time', async () => {
        await service.checkAndSend(ist(SUN1, '19:00'));
        expect(sendMock).toHaveBeenCalledTimes(1);
        expect(sendMock.mock.calls[0][0]).toBe('919000000001');
        expect(sendMock.mock.calls[0][2]).toEqual({ bodyValues: ['Priya'], buttonValue: expect.any(String) });
    });

    test('falls back to "there" when the student has no first name', async () => {
        await Profile.collection.updateOne({ _id: priya }, { $unset: { first_name: 1 } });
        await service.checkAndSend(ist(SUN1, '19:00'));
        expect(sendMock.mock.calls[0][2].bodyValues).toEqual(['there']);
    });

    test('catches up a missed tick, but not hours later', async () => {
        await service.checkAndSend(ist(SUN1, '20:30'));
        expect(sendMock).toHaveBeenCalledTimes(1);

        await PartnerYogaSend.deleteMany({});
        sendMock.mockClear();
        await service.checkAndSend(ist(SUN1, '21:05'));
        expect(sendMock).not.toHaveBeenCalled();
    });

    test('uses the Sunday slot when the batch has one', async () => {
        await Batch.deleteMany({}); await BatchSchedule.deleteMany({});
        await addBatch(courseId, [priya], [[0, '10:00'], [1, '19:00'], [3, '19:00']]);

        await service.checkAndSend(ist(SUN1, '10:00'));
        expect(sendMock).toHaveBeenCalledTimes(1);
    });

    test('nothing when the course toggle is off', async () => {
        await Course.updateOne({ _id: courseId }, { $set: { partner_yoga_enabled: false } });
        await service.checkAndSend(ist(SUN1, '19:00'));
        expect(sendMock).not.toHaveBeenCalled();
    });
});

describe('who receives it', () => {
    test.each([
        ['a trial student', { is_trial: true }],
        ['an unpaid student', { payment_status: 'unpaid' }],
        ['an inactive enrollment', { status: 'inactive' }],
        ['an expired enrollment', { expire_date: new Date('2026-10-01T00:00:00+05:30') }],
    ])('skips %s', async (_label, overrides) => {
        await Enrollment.deleteMany({});
        await enroll(priya, courseId, overrides);

        await service.checkAndSend(ist(SUN1, '19:00'));
        expect(sendMock).not.toHaveBeenCalled();
    });

    test('skips a paid student who is not on the batch roster', async () => {
        const outsider = await addStudent('919000000002', 'Asha');
        await enroll(outsider, courseId);

        await service.checkAndSend(ist(SUN1, '19:00'));
        expect(sendMock.mock.calls.map((c: any[]) => c[0])).toEqual(['919000000001']);
    });
});

describe('once per Sunday', () => {
    test('a later tick the same Sunday does not resend', async () => {
        await service.checkAndSend(ist(SUN1, '19:00'));
        await service.checkAndSend(ist(SUN1, '19:05'));
        expect(sendMock).toHaveBeenCalledTimes(1);
    });

    test('a student in two toggled courses gets one message', async () => {
        const course2 = await addCourse(true);
        await addBatch(course2, [priya]);
        await enroll(priya, course2);

        await service.checkAndSend(ist(SUN1, '19:00'));
        expect(sendMock).toHaveBeenCalledTimes(1);
    });

    test('a failed send is released and retried on the next tick', async () => {
        sendMock.mockResolvedValueOnce({ success: false, status: 500, message: 'rejected', data: {} });

        await service.checkAndSend(ist(SUN1, '19:00'));
        expect(await PartnerYogaSend.countDocuments({})).toBe(0);

        await service.checkAndSend(ist(SUN1, '19:05'));
        expect(sendMock).toHaveBeenCalledTimes(2);
        expect(routinesSent()).toEqual(['yoga_routine_1', 'yoga_routine_1']);
    });
});

describe('alternation', () => {
    test('Routine 1, then 2, then 1 on consecutive Sundays', async () => {
        await service.checkAndSend(ist(SUN1, '19:00'));
        await service.checkAndSend(ist(SUN2, '19:00'));
        await service.checkAndSend(ist(SUN3, '19:00'));
        expect(routinesSent()).toEqual(['yoga_routine_1', 'yoga_routine_2', 'yoga_routine_1']);
    });

    test('a student who joins later starts at Routine 1', async () => {
        await service.checkAndSend(ist(SUN1, '19:00'));

        const newcomer = await addStudent('919000000003', 'Meera');
        await Batch.updateOne({ _id: batchId }, { $push: { students: newcomer } });
        await enroll(newcomer, courseId);
        sendMock.mockClear();

        await service.checkAndSend(ist(SUN2, '19:00'));
        const byPhone = Object.fromEntries(sendMock.mock.calls.map((c: any[]) => [c[0], c[1]]));
        expect(byPhone).toEqual({ '919000000001': 'yoga_routine_2', '919000000003': 'yoga_routine_1' });
    });
});

describe('expiring link in the button', () => {
    test("the button carries the student's own expiring link to her routine", async () => {
        await service.checkAndSend(ist(SUN1, '19:00'));
        await service.checkAndSend(ist(SUN2, '19:00'));

        const tokens = sendMock.mock.calls.map((c: any[]) => c[2].buttonValue);
        expect(tokens[0]).not.toBe(tokens[1]);

        const [first, second] = await Promise.all(tokens.map((token: string) => ShortLink.findOne({ token }).lean()));
        expect(first.original_url).toBe('https://event.webinarjam.com/k50r1k/register/209omwugl');
        expect(second.original_url).toBe('https://event.webinarjam.com/k50r1k/register/3g085puyx');
        expect(first.phone).toBe('919000000001');
        expect(new Date(first.expires_at).getTime()).toBeGreaterThan(Date.now());
    });

    test('no expiring link means no send, and the claim is released for a retry', async () => {
        const saved = env.linkExpiryEnabled;
        env.linkExpiryEnabled = false;
        try {
            await service.checkAndSend(ist(SUN1, '19:00'));
            expect(sendMock).not.toHaveBeenCalled();
            expect(await PartnerYogaSend.countDocuments({})).toBe(0);
        } finally {
            env.linkExpiryEnabled = saved;
        }

        await service.checkAndSend(ist(SUN1, '19:05'));
        expect(sendMock).toHaveBeenCalledTimes(1);
    });
});

describe('pickSundaySendMinutes', () => {
    test('prefers the Sunday slot', () => {
        expect(pickSundaySendMinutes([{ day_of_week: 1, start_time: '19:00' }, { day_of_week: 0, start_time: '10:30' }])).toBe(630);
    });
    test('otherwise the most common weekday time, earliest on a tie', () => {
        expect(pickSundaySendMinutes([
            { day_of_week: 1, start_time: '19:00' }, { day_of_week: 2, start_time: '7:00' },
            { day_of_week: 3, start_time: '19:00' }
        ])).toBe(1140);
        expect(pickSundaySendMinutes([{ day_of_week: 1, start_time: '19:00' }, { day_of_week: 2, start_time: '07:00' }])).toBe(420);
    });
    test('null when the batch has no usable slot', () => {
        expect(pickSundaySendMinutes([])).toBeNull();
    });
});
