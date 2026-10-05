import { describe, test, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';

/** Today's class link for a new funnel buyer, against a real Mongo. Only the WhatsApp senders are stubbed. */

const webinarSend = vi.hoisted(() => vi.fn());
const zoomSend = vi.hoisted(() => vi.fn());
const automationOn = vi.hoisted(() => vi.fn(async () => true));

vi.mock('@/services/Whatsapp/sendWebinarReminder.service', () => ({ default: { sendBulkReminders: webinarSend } }));
vi.mock('@/services/Whatsapp/sendReminder.service', () => ({ default: { sendBulkReminders: zoomSend } }));
vi.mock('@/services/AutomationControl/automationControl.service', () => ({ isAutomationEnabled: automationOn }));

let mongo: MongoMemoryServer;
let sendTodayClassLink: typeof import('@/services/Funnel/funnelTodayClass.service').sendTodayClassLink;
let db: mongoose.mongo.Db;

const oid = () => new mongoose.Types.ObjectId();
const PHONE = '919000000001';
const LINK = 'https://event.webinarjam.com/k50r1k/register/g8oq0yao';
// Pinned to 12:00 IST so "already passed" / "still ahead" are deterministic.
const NOW = (() => {
    const d = new Date();
    d.setUTCHours(6, 30, 0, 0);
    return d;
})();
const TODAY = new Date(NOW.getTime() + 5.5 * 3600e3).getUTCDay();
const OTHER_DAY = (TODAY + 1) % 7;
const ok = { success: true };

let studentId: mongoose.Types.ObjectId;
let batchId: mongoose.Types.ObjectId;

const run = () => sendTodayClassLink(String(studentId), PHONE, NOW);

const seed = async ({ types = 'webinar', day = TODAY, start = '11:30', sub = {} as Record<string, unknown>, batch = {} as Record<string, unknown> } = {}) => {
    const courseId = oid();
    studentId = oid();
    batchId = oid();
    await db.collection('courses').insertOne({ _id: courseId, title: 'P101', types });
    await db.collection('batches').insertOne({
        _id: batchId, title: 'P101 - 11:30 AM', course_id: courseId, students: [studentId],
        zoom_join_url: 'https://zoom.us/j/123',
        start_date: new Date(Date.now() - 30 * 86400e3), end_date: new Date(Date.now() + 300 * 86400e3),
        ...batch
    });
    await db.collection('batchschedules').insertOne({
        batch_id: batchId, day_of_week: day, start_time: start, end_time: '23:59',
        webinar_link: LINK, webinar_link_mode: 'single'
    });
    await db.collection('razorpay_subscriptions').insertOne({
        student_id: studentId, course_id: courseId, funnel_id: oid(), batch_id: batchId,
        state: 'authenticated', authenticated_at: new Date(NOW.getTime() - 5 * 60e3), today_class_link_sent_at: null,
        ...sub
    });
};

const flag = async () => (await db.collection('razorpay_subscriptions').findOne({ student_id: studentId }))?.today_class_link_sent_at;

beforeAll(async () => {
    mongo = await MongoMemoryServer.create();
    await mongoose.connect(mongo.getUri());
    db = mongoose.connection.db!;
    await import('@/models/Courses/course.model');
    sendTodayClassLink = (await import('@/services/Funnel/funnelTodayClass.service')).sendTodayClassLink;
}, 120000);

afterAll(async () => {
    await mongoose.disconnect();
    await mongo?.stop();
});

beforeEach(async () => {
    await db.dropDatabase();
    webinarSend.mockReset().mockResolvedValue(ok);
    zoomSend.mockReset().mockResolvedValue(ok);
    automationOn.mockReset().mockResolvedValue(true);
});

describe('sendTodayClassLink', () => {
    test("class time already passed (11:30, now 12:00) — sends today's link right away", async () => {
        await seed({ start: '11:30' });
        await run();

        expect(webinarSend).toHaveBeenCalledWith([PHONE], LINK, 'single');
        expect(await flag()).toBeInstanceOf(Date);
    });

    test('class still ahead today (14:00) — sends nothing, the regular reminders will', async () => {
        await seed({ start: '14:00' });
        await run();

        expect(webinarSend).not.toHaveBeenCalled();
        expect(await flag()).toBeNull();
    });

    test('class within 15 min (12:10) — sends now, the last regular reminder has already gone', async () => {
        await seed({ start: '12:10' });
        await run();

        expect(webinarSend).toHaveBeenCalledTimes(1);
    });

    test('class just over 15 min away (12:20) — left to the 15-minute reminder', async () => {
        await seed({ start: '12:20' });
        await run();

        expect(webinarSend).not.toHaveBeenCalled();
    });

    test('sends only once', async () => {
        await seed();
        await run();
        await run();

        expect(webinarSend).toHaveBeenCalledTimes(1);
    });

    test('sends nothing when her batch has no class today', async () => {
        await seed({ day: OTHER_DAY });
        await run();

        expect(webinarSend).not.toHaveBeenCalled();
    });

    test('a live course gets the batch Zoom link', async () => {
        await seed({ types: 'live' });
        await run();

        expect(zoomSend).toHaveBeenCalledWith([PHONE], 'https://zoom.us/j/123');
        expect(webinarSend).not.toHaveBeenCalled();
    });

    test('ignores a purchase that did not come from the funnel', async () => {
        await seed({ sub: { funnel_id: null } });
        await run();

        expect(webinarSend).not.toHaveBeenCalled();
    });

    test('ignores an old purchase (a returning student re-verifying)', async () => {
        await seed({ sub: { authenticated_at: new Date(NOW.getTime() - 3 * 86400e3) } });
        await run();

        expect(webinarSend).not.toHaveBeenCalled();
    });

    test('ignores a batch that is not running today', async () => {
        await seed({ batch: { end_date: new Date(NOW.getTime() - 2 * 86400e3) } });
        await run();

        expect(webinarSend).not.toHaveBeenCalled();
    });

    test('respects the Class Reminders automation switch', async () => {
        await seed();
        automationOn.mockResolvedValue(false);
        await run();

        expect(webinarSend).not.toHaveBeenCalled();
        expect(await flag()).toBeNull();
    });

    test('a failed send releases the claim so a later verify retries', async () => {
        await seed();
        webinarSend.mockResolvedValueOnce({ success: false });
        await run();
        expect(await flag()).toBeNull();

        await run();
        expect(webinarSend).toHaveBeenCalledTimes(2);
        expect(await flag()).toBeInstanceOf(Date);
    });
});
