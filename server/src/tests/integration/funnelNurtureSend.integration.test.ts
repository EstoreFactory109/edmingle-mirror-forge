import { describe, test, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';

/**
 * The nurture cron end to end against a real Mongo, with only MSG91 stubbed.
 *
 * What it pins is mostly what must NOT happen: no second copy of a stage, no
 * message to someone who has paid, no burst when a lead is picked up late.
 */

let mongo: MongoMemoryServer;
let FunnelLead: typeof import('@/models/Funnel/funnelLead.model').default;
let Funnel: typeof import('@/models/Funnel/funnel.model').default;
let Profile: typeof import('@/models/Profile/profile.model').default;
let Subscription: typeof import('@/models/Payments/subscription.model').default;
let service: any;

const sendMock = vi.hoisted(() => vi.fn());
vi.mock('@/services/Msg91/sendMsg91Otp.service', () => ({ sendMsg91WaTemplate: sendMock }));

// Always inside the send window, so quiet hours never make this flaky. The
// window itself is covered by funnelNurture.test.ts.
vi.mock('@/services/Funnel/funnelNurture', async (importOriginal) => {
    const actual: any = await importOriginal();
    return { ...actual, isWithinSendWindow: () => true };
});

const COURSE_ID = new mongoose.Types.ObjectId();
const SLUG = 'prenatal-onwards-program';
const DEMO_VIDEO = 'https://event.webinarjam.com/k50r1k/register/demo123';
const ok = () => ({ success: true, status: 200, message: 'sent', data: {} });

let profileId: mongoose.Types.ObjectId;

beforeAll(async () => {
    process.env.MSG91_WA_FUNNEL_NURTURE_1_TEMPLATE = 'funnel_nurture_1';
    process.env.MSG91_WA_FUNNEL_NURTURE_2_TEMPLATE = 'funnel_nurture_2';
    process.env.MSG91_WA_FUNNEL_NURTURE_3_TEMPLATE = 'funnel_nurture_3';
    process.env.LINK_BASE_URL = 'https://app.pregnancy101.in';
    // Stage 1 mints an expiring link for the funnel's demo video, so the
    // expiring-link feature has to be on for that stage to send at all.
    process.env.LINK_EXPIRY_ENABLED = 'true';
    process.env.LINK_MAX_CLICKS = '3';
    process.env.LINK_TTL_HOURS = '48';

    mongo = await MongoMemoryServer.create();
    await mongoose.connect(mongo.getUri());

    FunnelLead = (await import('@/models/Funnel/funnelLead.model')).default;
    Funnel = (await import('@/models/Funnel/funnel.model')).default;
    Profile = (await import('@/models/Profile/profile.model')).default;
    Subscription = (await import('@/models/Payments/subscription.model')).default;

    const mod = await import('@/services/BackgroundAutomation/funnelNurtureAutomation.service');
    service = mod.FunnelNurtureAutomationService.getInstance();
}, 120000);

afterAll(async () => {
    await mongoose.disconnect();
    await mongo?.stop();
});

const seed = async () => {
    await Promise.all([
        FunnelLead.deleteMany({}),
        Funnel.deleteMany({}),
        Profile.deleteMany({}),
        Subscription.deleteMany({})
    ]);

    profileId = new mongoose.Types.ObjectId();
    await Profile.create({
        _id: profileId,
        first_name: 'Priya',
        email: 'priya.test@funnel.pregnancy101.invalid',
        phone: '919000000001',
        role: 'student',
        signup_source: 'funnel',
        verified: false
    } as any);

    await (Funnel as any).collection.insertOne({
        slug: SLUG,
        course_id: COURSE_ID,
        status: 'published',
        demo_video_url: DEMO_VIDEO
    });
};

/** A lead that registered `hoursAgo` and has had `sent` already. */
const makeLead = async (hoursAgo: number, sent: string[] = []) => {
    const lead = await FunnelLead.create({
        profile_id: profileId,
        funnel_slug: SLUG,
        is_new_account: true,
        week: 30,
        main_concern: 'back_hip_pain',
        nurture_sent: sent
    } as any);
    // createdAt is immutable under `timestamps`, so backdate via the driver.
    await FunnelLead.collection.updateOne(
        { _id: lead._id } as any,
        { $set: { createdAt: new Date(Date.now() - hoursAgo * 60 * 60 * 1000) } }
    );
    return lead;
};

beforeEach(async () => {
    sendMock.mockReset();
    sendMock.mockResolvedValue(ok());
    await seed();
});

describe('funnel nurture automation', () => {
    test('sends stage1 an hour after registration', async () => {
        await makeLead(1.5);

        await service.checkAndSend();

        expect(sendMock).toHaveBeenCalledTimes(1);
        const [phone, template, options] = sendMock.mock.calls[0] as any[];
        expect(phone).toBe('919000000001');
        expect(template).toBe('funnel_nurture_1');
        expect(options.bodyValues[0]).toBe('Priya');
        expect(options.bodyValues[1]).toBe('30');
        // An expiring per-recipient link, never the raw webinar URL.
        expect(options.bodyValues[2]).toMatch(/^https:\/\/app\.pregnancy101\.in\/r\/.+/);
        expect(options.bodyValues[2]).not.toContain('webinarjam');
        expect(options.bodyValues[3]).toBe(`https://app.pregnancy101.in/f/${SLUG}/plan`);
    });

    test('skips stage1 entirely when the funnel has no demo video', async () => {
        // Rather than sending a message whose whole point is a video link.
        await Funnel.collection.updateOne({ slug: SLUG }, { $set: { demo_video_url: '' } });
        await makeLead(1.5);

        await service.checkAndSend();

        expect(sendMock).not.toHaveBeenCalled();
        await Funnel.collection.updateOne({ slug: SLUG }, { $set: { demo_video_url: DEMO_VIDEO } });
    });

    test('never puts the raw webinar URL in the message', async () => {
        // demo_video_url is deliberately kept out of the public funnel payload
        // so it cannot be read off a page and forwarded; a WhatsApp body would
        // hand it out just as freely.
        await makeLead(1.5);

        await service.checkAndSend();

        const payload = JSON.stringify(sendMock.mock.calls[0]);
        expect(payload).not.toContain(DEMO_VIDEO);
        expect(payload).not.toContain('webinarjam');
    });

    test('does not send before the first stage is due', async () => {
        await makeLead(0.25);

        await service.checkAndSend();

        expect(sendMock).not.toHaveBeenCalled();
    });

    test('records the stage so a second run sends nothing', async () => {
        await makeLead(1.5);

        await service.checkAndSend();
        expect(sendMock).toHaveBeenCalledTimes(1);

        sendMock.mockClear();
        await service.checkAndSend();
        expect(sendMock).not.toHaveBeenCalled();
    });

    test('stage2 carries her concern and a live 10% offer link', async () => {
        await makeLead(25, ['stage1']);

        await service.checkAndSend();

        const [, template, options] = sendMock.mock.calls[0] as any[];
        expect(template).toBe('funnel_nurture_2');
        expect(options.bodyValues[2]).toBe('back and hip pain');

        const lead: any = await FunnelLead.findOne({}).lean();
        expect(lead.discount_percent).toBe(10);
        expect(lead.discount_expires_at.getTime()).toBeGreaterThan(Date.now());
        // The link she receives must carry the token that was actually stored.
        expect(options.bodyValues[3]).toBe(`https://app.pregnancy101.in/f/${SLUG}/plan?d=${lead.discount_token}`);
    });

    test('stage3 raises the offer to 20%', async () => {
        await makeLead(49, ['stage1', 'stage2']);

        await service.checkAndSend();

        const [, template] = sendMock.mock.calls[0] as any[];
        expect(template).toBe('funnel_nurture_3');
        const lead: any = await FunnelLead.findOne({}).lean();
        expect(lead.discount_percent).toBe(20);
    });

    test('stops completely after the third message', async () => {
        await makeLead(200, ['stage1', 'stage2', 'stage3']);

        await service.checkAndSend();

        expect(sendMock).not.toHaveBeenCalled();
    });

    test('never messages someone who has already paid', async () => {
        // The entire point of the sequence — offering a discount to a paying
        // customer for something she already owns would be a real incident.
        await makeLead(25, ['stage1']);
        await Subscription.collection.insertOne({
            student_id: profileId,
            course_id: COURSE_ID,
            state: 'active'
        } as any);

        await service.checkAndSend();

        expect(sendMock).not.toHaveBeenCalled();
        const lead: any = await FunnelLead.findOne({}).lean();
        expect(lead.converted_at).not.toBeNull();
    });

    test('a failed send is retried rather than silently skipped', async () => {
        await makeLead(1.5);
        sendMock.mockResolvedValue({ success: false, status: 500, message: 'nope', data: null });

        await service.checkAndSend();
        const afterFail: any = await FunnelLead.findOne({}).lean();
        expect(afterFail.nurture_sent).toEqual([]);

        sendMock.mockResolvedValue(ok());
        await service.checkAndSend();
        const afterRetry: any = await FunnelLead.findOne({}).lean();
        expect(afterRetry.nurture_sent).toEqual(['stage1']);
    });

    test('a lead picked up late gets stage1 first, not a burst', async () => {
        // 60h, not 72h: the service's window is `createdAt >= now - 72h`, so a
        // lead created exactly 72h ago sits on the boundary and drops out as
        // milliseconds elapse between this line and the run below.
        await makeLead(60);

        await service.checkAndSend();

        expect(sendMock).toHaveBeenCalledTimes(1);
        expect((sendMock.mock.calls[0] as any[])[1]).toBe('funnel_nurture_1');
    });

    test('leaves a long-cold lead alone entirely', async () => {
        // Weeks old: "still thinking it over?" about last month is worse silence.
        await makeLead(24 * 30);

        await service.checkAndSend();

        expect(sendMock).not.toHaveBeenCalled();
    });
});

/**
 * Once she pays, this sequence goes silent — at EVERY stage, and whatever shape
 * the payment record happens to take at that instant.
 *
 * One test covering one state at one stage was not enough for a rule this
 * important. A discount offered to someone who has already paid is a real
 * incident, and the states below are all reachable within minutes of a purchase
 * depending on which webhook has landed.
 */
describe('a paying customer is never messaged', () => {
    const payWith = (fields: Record<string, unknown>) =>
        Subscription.collection.insertOne({
            student_id: profileId,
            course_id: COURSE_ID,
            ...fields
        } as any);

    test('pays within the first hour, before stage1 is even due', async () => {
        // The real-world pattern: register, pay the ₹99 minutes later. Stage 1
        // comes due at +1h and must find her already bought.
        await makeLead(1.5);
        await payWith({ state: 'authenticated', authenticated_at: new Date() });

        await service.checkAndSend();

        expect(sendMock).not.toHaveBeenCalled();
    });

    test.each([
        ['authenticated', { state: 'authenticated', authenticated_at: new Date() }],
        ['active', { state: 'active' }],
        ['pending', { state: 'pending' }],
        ['halted', { state: 'halted' }],
        ['completed', { state: 'completed' }]
    ])('no stage2 for a %s mandate', async (_label, fields) => {
        await makeLead(25, ['stage1']);
        await payWith(fields);

        await service.checkAndSend();

        expect(sendMock).not.toHaveBeenCalled();
    });

    test('no stage3 either, at the very end of the sequence', async () => {
        await makeLead(49, ['stage1', 'stage2']);
        await payWith({ state: 'active' });

        await service.checkAndSend();

        expect(sendMock).not.toHaveBeenCalled();
    });

    test('an enrollment alone is enough, with no subscription row at all', async () => {
        // The mandate webhook and the enrollment write are separate paths;
        // whichever lands first has to stop the sequence.
        await makeLead(25, ['stage1']);
        const Enrollment = (await import('@/models/EnrollmentAndStudentManagement/enrollments.model')).default;
        await Enrollment.collection.insertOne({
            student_id: profileId,
            course_id: COURSE_ID,
            status: 'active'
        } as any);

        await service.checkAndSend();

        expect(sendMock).not.toHaveBeenCalled();
    });

    test('paid and then CANCELLED is still paid, as far as this sequence is concerned', async () => {
        // She belongs to the win-back sequence now. Without this she would be
        // offered the same two discounts twice, on two different clocks.
        await makeLead(25, ['stage1']);
        await payWith({ state: 'cancelled', authenticated_at: new Date(), cancelled_at: new Date() });

        await service.checkAndSend();

        expect(sendMock).not.toHaveBeenCalled();
    });

    test('she drops out permanently, not just for this run', async () => {
        await makeLead(25, ['stage1']);
        await payWith({ state: 'active' });

        await service.checkAndSend();
        const lead: any = await FunnelLead.findOne({}).lean();
        expect(lead.converted_at).not.toBeNull();

        // Even with the payment record gone, converted_at keeps her out.
        await Subscription.deleteMany({});
        await service.checkAndSend();
        expect(sendMock).not.toHaveBeenCalled();
    });
});
