import { describe, test, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import express, { type Express } from 'express';
import request from 'supertest';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';

/**
 * The demo-week WhatsApps and STOP handling end to end against a real Mongo,
 * MSG91 stubbed. `now` is passed explicitly so every case pins an IST moment.
 */

const sendMock = vi.hoisted(() => vi.fn());
vi.mock('@/services/Msg91/sendMsg91Otp.service', async () => {
    const actual = await vi.importActual<typeof import('@/services/Msg91/sendMsg91Otp.service')>(
        '@/services/Msg91/sendMsg91Otp.service',
    );
    return { ...actual, sendMsg91WaTemplate: sendMock };
});

let mongo: MongoMemoryServer;
let app: Express;
let Profile: any;
let Sub: any;
let WhatsappInbound: any;
let service: any;
let nurture: any;
let FunnelLead: any;
let Funnel: any;

const ok = () => ({ success: true, status: 200, message: 'sent', data: {} });
const ist = (date: string, time: string) => new Date(`${date}T${time}:00+05:30`);
const PHONE = '919000000001';
const TOKEN = 'inbound-secret-123';
let profileId: mongoose.Types.ObjectId;

beforeAll(async () => {
    process.env.MSG91_WA_FUNNEL_B1_TEMPLATE = 'b1';
    process.env.MSG91_WA_FUNNEL_B4_TEMPLATE = 'b4';
    process.env.MSG91_WA_FUNNEL_B5_TEMPLATE = 'b5';
    process.env.MSG91_WA_FUNNEL_B7_TEMPLATE = 'b7';
    process.env.MSG91_WA_FUNNEL_B8_TEMPLATE = 'b8';
    process.env.MSG91_WA_FUNNEL_NURTURE_1_TEMPLATE = 'funnel_nurture_1';
    process.env.MSG91_WA_FUNNEL_A1_TEMPLATE = 'a1';
    process.env.FUNNEL_LIVE_QA_ANCHOR_SATURDAY = '2026-11-07';
    process.env.FUNNEL_LIVE_QA_TIMES = '10:00,19:00';
    process.env.MSG91_INBOUND_TOKEN = TOKEN;

    mongo = await MongoMemoryServer.create();
    await mongoose.connect(mongo.getUri());

    Profile = (await import('@/models/Profile/profile.model')).default;
    Sub = (await import('@/models/Payments/subscription.model')).default;
    WhatsappInbound = (await import('@/models/AuditLog/whatsappInbound.model')).default;
    FunnelLead = (await import('@/models/Funnel/funnelLead.model')).default;
    Funnel = (await import('@/models/Funnel/funnel.model')).default;
    service = (await import('@/services/BackgroundAutomation/funnelDemoWeekAutomation.service'))
        .FunnelDemoWeekAutomationService.getInstance();
    nurture = (await import('@/services/BackgroundAutomation/funnelNurtureAutomation.service'))
        .FunnelNurtureAutomationService.getInstance();

    const routes = (await import('@/routes/msg91/msg91Inbound.routes')).default;
    app = express();
    app.use(express.json());
    app.use('/api/msg91', routes);
}, 120000);

afterAll(async () => {
    await mongoose.disconnect();
    await mongo?.stop();
});

beforeEach(async () => {
    sendMock.mockReset();
    sendMock.mockResolvedValue(ok());
    await Promise.all([Profile, Sub, WhatsappInbound, FunnelLead, Funnel].map((m) => m.deleteMany({})));
    profileId = new mongoose.Types.ObjectId();
    await Profile.collection.insertOne({ _id: profileId, first_name: 'Priya', phone: PHONE, role: 'student', email: 'p@x.invalid' });
});

// Paid Monday 2 Nov at 14:00 IST; first debit on the 9th.
const PAID = ist('2026-11-02', '14:00');
const makeSub = (over: Record<string, unknown> = {}) => Sub.create({
    student_id: profileId, user_id: String(profileId), course_id: new mongoose.Types.ObjectId(),
    funnel_id: new mongoose.Types.ObjectId(), razorpay_subscription_id: `sub_${new mongoose.Types.ObjectId()}`,
    razorpay_plan_id: 'plan_1', upfront_amount_paise: 9900, recurring_amount_paise: 100000, total_count: 120,
    state: 'authenticated', authenticated_at: PAID, start_at: ist('2026-11-09', '14:00'), ...over,
} as any);

const templates = () => sendMock.mock.calls.map((c: any[]) => c[1]);

describe('demo week', () => {
    test('walks the whole week at the right moments, each message once', async () => {
        await makeSub();
        for (const at of [
            ist('2026-11-02', '14:05'), ist('2026-11-02', '14:10'), // B1, then nothing more that day
            ist('2026-11-06', '18:00'),                             // Friday: B4 and the day-5 check-in
            ist('2026-11-07', '09:00'),                             // Saturday 1 h before the 10 AM live
            ist('2026-11-07', '11:00'),                             // day 6: plan starts on the 9th
            ist('2026-11-07', '11:05'),
        ]) await service.checkAndSend(at);

        expect(templates()).toEqual(['b1', 'b4', 'b7', 'b5', 'b8']);
        expect(sendMock.mock.calls[0][2].bodyValues).toEqual(['Priya', '10 AM', expect.stringContaining('youtube.com')]);
        expect(sendMock.mock.calls[4][2].bodyValues).toEqual(['Priya', '9 November', '₹1,000']);
        expect((await Sub.findOne({}).lean()).demo_week_sent.sort()).toEqual(['B1', 'B4', 'B5', 'B7', 'B8']);
    });

    test('overlapping ticks (or two workers) that read the same row send a message once', async () => {
        await makeSub();
        const at = ist('2026-11-02', '14:05');
        // Started together, so every tick reads the row before any has claimed.
        await Promise.all([1, 2, 3].map(() => service.checkAndSend(at)));
        expect(templates()).toEqual(['b1']);
    });

    test('a failed send is released and retried on the next tick', async () => {
        await makeSub();
        sendMock.mockResolvedValueOnce({ success: false, status: 500, message: 'rejected', data: {} });
        await service.checkAndSend(ist('2026-11-02', '14:05'));
        expect((await Sub.findOne({}).lean()).demo_week_sent).toEqual([]);
        await service.checkAndSend(ist('2026-11-02', '14:10'));
        expect(templates()).toEqual(['b1', 'b1']);
        expect((await Sub.findOne({}).lean()).demo_week_sent).toEqual(['B1']);
    });

    test('after cancelling: live messages continue, check-in and plan reminder do not', async () => {
        await makeSub({ state: 'cancelled', cancel_requested_at: ist('2026-11-02', '14:30'), demo_week_sent: ['B1'] });
        await service.checkAndSend(ist('2026-11-06', '18:00'));
        await service.checkAndSend(ist('2026-11-07', '11:00'));
        expect(templates()).toEqual(['b4']);
    });

    test('nothing for a ₹0 re-subscribe or a non-funnel mandate', async () => {
        await makeSub({ upfront_amount_paise: 0 });
        await makeSub({ funnel_id: null });
        await service.checkAndSend(ist('2026-11-02', '14:05'));
        expect(sendMock).not.toHaveBeenCalled();
    });

    test('honours the 8 PM cut-off, except for the live reminder', async () => {
        await makeSub({ authenticated_at: ist('2026-11-06', '20:30'), start_at: ist('2026-11-13', '20:30') });
        await service.checkAndSend(ist('2026-11-06', '20:35'));
        expect(sendMock).not.toHaveBeenCalled();
        await service.checkAndSend(ist('2026-11-07', '09:00'));
        // 9 AM: the welcome that waited overnight, and the 1-hour-before reminder.
        expect(templates().sort()).toEqual(['b1', 'b5']);
    });
});

describe('STOP via the MSG91 inbound webhook', () => {
    const post = (body: unknown, token = TOKEN) => request(app).post(`/api/msg91/inbound?token=${token}`).send(body as any);

    test('refuses a call without the right token, and changes nothing', async () => {
        const res = await post({ customerNumber: PHONE, text: 'STOP' }, 'wrong');
        expect(res.status).toBe(403);
        expect((await Profile.findById(profileId).lean()).whatsapp_marketing_opt_out_at ?? null).toBeNull();
        expect(await WhatsappInbound.countDocuments({})).toBe(0);
    });

    test('STOP opts her out of marketing; START opts her back in; every reply is logged', async () => {
        expect((await post({ customerNumber: PHONE, text: ' Stop ' })).status).toBe(200);
        expect((await Profile.findById(profileId).lean()).whatsapp_marketing_opt_out_at).toBeTruthy();

        await post({ customerNumber: PHONE, text: 'START' });
        expect((await Profile.findById(profileId).lean()).whatsapp_marketing_opt_out_at).toBeNull();

        await post({ customerNumber: PHONE, text: '2' });
        const log = await WhatsappInbound.find({}).sort({ createdAt: 1 }).lean();
        expect(log.map((l: any) => [l.text.trim(), l.action])).toEqual([['Stop', 'opt_out'], ['START', 'opt_in'], ['2', 'none']]);
    });

    test('a sentence that merely contains "stop" is not a STOP', async () => {
        await post({ customerNumber: PHONE, text: "please don't stop the classes" });
        await post({ customerNumber: PHONE, text: 'my baby kicks never stop' });
        expect((await Profile.findById(profileId).lean()).whatsapp_marketing_opt_out_at ?? null).toBeNull();
    });

    test('matches a bare 10-digit number and the Cloud API payload shape', async () => {
        await post({ entry: [{ changes: [{ value: { messages: [{ from: '9000000001', text: { body: 'STOP' } }] } }] }] });
        expect((await Profile.findById(profileId).lean()).whatsapp_marketing_opt_out_at).toBeTruthy();
    });

    test('after STOP: no B7/B8, no sequence A, but class-week info still goes', async () => {
        await post({ customerNumber: PHONE, text: 'STOP' });

        await makeSub({ demo_week_sent: ['B1'] });
        await service.checkAndSend(ist('2026-11-06', '18:00'));
        expect(templates()).toEqual(['b4']);

        sendMock.mockClear();
        await Funnel.collection.insertOne({ slug: 'p101', course_id: new mongoose.Types.ObjectId(), status: 'published' });
        const lead = await FunnelLead.create({ profile_id: profileId, funnel_slug: 'p101', is_new_account: true, week: 20 } as any);
        await FunnelLead.collection.updateOne({ _id: lead._id }, { $set: { createdAt: ist('2026-11-06', '10:00') } });
        await nurture.checkAndSend(ist('2026-11-06', '11:00'));
        expect(sendMock).not.toHaveBeenCalled();
    });
});
