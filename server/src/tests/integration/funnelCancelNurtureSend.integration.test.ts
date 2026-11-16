import { describe, test, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';

/**
 * The win-back cron end to end against a real Mongo, with only MSG91 stubbed.
 *
 * Almost every test here is about who must NOT be messaged. Sending the 10%
 * offer one message too late costs a sale; sending it to someone who already
 * pays ₹1000 a month, or who cannot redeem it, costs money and trust.
 */

let mongo: MongoMemoryServer;
let FunnelLead: typeof import('@/models/Funnel/funnelLead.model').default;
let Funnel: typeof import('@/models/Funnel/funnel.model').default;
let Profile: typeof import('@/models/Profile/profile.model').default;
let Subscription: typeof import('@/models/Payments/subscription.model').default;
let service: any;

const sendMock = vi.hoisted(() => vi.fn());
vi.mock('@/services/Msg91/sendMsg91Otp.service', () => ({ sendMsg91WaTemplate: sendMock }));

// Always inside the send window, so quiet hours never make this flaky.
vi.mock('@/services/Funnel/funnelNurture', async (importOriginal) => {
    const actual: any = await importOriginal();
    return { ...actual, isWithinSendWindow: () => true };
});

const COURSE_ID = new mongoose.Types.ObjectId();
const FUNNEL_ID = new mongoose.Types.ObjectId();
const SLUG = 'prenatal-onwards-program';
const ok = () => ({ success: true, status: 200, message: 'sent', data: {} });
const HOURS = (n: number) => n * 60 * 60 * 1000;

let profileId: mongoose.Types.ObjectId;
let env: any;

beforeAll(async () => {
    process.env.MSG91_WA_FUNNEL_NURTURE_2_TEMPLATE = 'funnel_nurture_2';
    process.env.MSG91_WA_FUNNEL_NURTURE_3_TEMPLATE = 'funnel_nurture_3';
    // Only the overlap test uses stage 1, but it has to be set: without a
    // template that sequence skips the lead before it ever reaches the purchase
    // check, and the test would pass without exercising anything.
    process.env.MSG91_WA_FUNNEL_NURTURE_1_TEMPLATE = 'funnel_nurture_1';
    process.env.LINK_BASE_URL = 'https://app.pregnancy101.in';

    mongo = await MongoMemoryServer.create();
    await mongoose.connect(mongo.getUri());

    FunnelLead = (await import('@/models/Funnel/funnelLead.model')).default;
    Funnel = (await import('@/models/Funnel/funnel.model')).default;
    Profile = (await import('@/models/Profile/profile.model')).default;
    Subscription = (await import('@/models/Payments/subscription.model')).default;

    env = (await import('@/config/configurations')).env;
    const mod = await import('@/services/BackgroundAutomation/funnelCancelNurtureAutomation.service');
    service = mod.FunnelCancelNurtureAutomationService.getInstance();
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
        email: 'priya.cancel@funnel.pregnancy101.invalid',
        phone: '919000000001',
        role: 'student',
        signup_source: 'funnel',
        verified: false
    } as any);

    await (Funnel as any).collection.insertOne({
        _id: FUNNEL_ID,
        slug: SLUG,
        course_id: COURSE_ID,
        status: 'published',
        offer: { recurring_amount: 100000 }
    });

    await FunnelLead.create({
        profile_id: profileId,
        funnel_slug: SLUG,
        is_new_account: true,
        week: 30,
        main_concern: 'back_hip_pain'
    } as any);
};

/**
 * Every run happens at noon IST tomorrow: C2 is a clock time ("next day,
 * 11 AM"), so elapsed hours alone do not say whether it is due; tomorrow so an
 * offer's midnight expiry is still in the real future.
 */
const NOW = (() => {
    const istDay = Math.floor((Date.now() + 5.5 * 3600e3) / 864e5) + 1;
    return new Date(istDay * 864e5 - 5.5 * 3600e3 + 12 * 3600e3);
})();

/** A mandate she authorised and then left, `hoursAgo` before NOW. */
const makeCancelled = async (hoursAgo: number, overrides: Record<string, unknown> = {}) =>
    Subscription.create({
        student_id: profileId,
        user_id: String(profileId),
        course_id: COURSE_ID,
        funnel_id: FUNNEL_ID,
        razorpay_subscription_id: `sub_${new mongoose.Types.ObjectId()}`,
        razorpay_plan_id: 'plan_test',
        upfront_amount_paise: 9900,
        recurring_amount_paise: 100000,
        total_count: 120,
        state: 'cancelled',
        authenticated_at: new Date(NOW.getTime() - HOURS(hoursAgo + 1)),
        cancel_requested_at: new Date(NOW.getTime() - HOURS(hoursAgo)),
        cancelled_at: new Date(NOW.getTime() - HOURS(hoursAgo)),
        last_charge_at: null,
        paid_count: 0,
        ...overrides
    } as any);

beforeEach(async () => {
    sendMock.mockReset();
    sendMock.mockResolvedValue(ok());
    await seed();
});

describe('sends the win-back offers', () => {
    test('10% off 2 hours after she cancels', async () => {
        await makeCancelled(25);

        await service.checkAndSend(NOW);

        expect(sendMock).toHaveBeenCalledTimes(1);
        const [phone, template, options] = sendMock.mock.calls[0] as any[];
        expect(phone).toBe('919000000001');
        expect(template).toBe('funnel_nurture_2');
        expect(options.bodyValues[0]).toBe('Priya');
        expect(options.bodyValues[1]).toBe('30');
        expect(options.bodyValues[2]).toBe('back and hip pain');
        // Straight to her plan, carrying the offer token.
        expect(options.bodyValues[3]).toMatch(
            new RegExp(`^https://app\\.pregnancy101\\.in/f/${SLUG}/plan\\?d=.+`)
        );
    });

    test('the offer it stores is the one the link can actually redeem', async () => {
        await makeCancelled(25);

        await service.checkAndSend(NOW);

        const [, , options] = sendMock.mock.calls[0] as any[];
        const token = new URL(options.bodyValues[3]).searchParams.get('d');

        const lead: any = await FunnelLead.findOne({ profile_id: profileId }).lean();
        expect(lead.discount_token).toBe(token);
        expect(lead.discount_percent).toBe(10);
        expect(new Date(lead.discount_expires_at).getTime()).toBeGreaterThan(Date.now());
    });

    test('20% off the following day, and then it stops', async () => {
        const sub = await makeCancelled(49);
        await FunnelLead.updateOne(
            { profile_id: profileId },
            {
                $set: {
                    cancel_nurture_sent: ['cancel_stage2'],
                    cancel_nurture_last_sent_at: new Date(NOW.getTime() - HOURS(25))
                }
            }
        );

        await service.checkAndSend(NOW);
        expect(sendMock).toHaveBeenCalledTimes(1);
        expect(sendMock.mock.calls[0][1]).toBe('funnel_nurture_3');

        // Nothing further, ever.
        sendMock.mockClear();
        await service.checkAndSend(NOW);
        expect(sendMock).not.toHaveBeenCalled();
        expect(sub).toBeTruthy();
    });

    test('a halted mandate counts as cancelling', async () => {
        // How a mandate revoked in the UPI app reaches us.
        await makeCancelled(25, { state: 'halted', cancelled_at: null, cancel_reason: 'inferred_halted' });

        await service.checkAndSend(NOW);

        expect(sendMock).toHaveBeenCalledTimes(1);
    });
});

describe('refuses — each of these would be a message she should never get', () => {
    test('says nothing in the first 2 hours', async () => {
        await makeCancelled(1.5);

        await service.checkAndSend(NOW);

        expect(sendMock).not.toHaveBeenCalled();
    });

    test('never messages someone who PAID a monthly cycle and then cancelled', async () => {
        // The whole feature is scoped to "cancelled before the ₹1000". Someone
        // who paid one and left is a different conversation, and offering her
        // 20% off reads as a refund she is not getting.
        await makeCancelled(25, { last_charge_at: new Date(NOW.getTime() - HOURS(30)), paid_count: 1 });

        await service.checkAndSend(NOW);

        expect(sendMock).not.toHaveBeenCalled();
    });

    test('never messages someone whose mandate merely EXPIRED without authorising', async () => {
        // She never paid the ₹99 at all — she belongs to the pre-purchase
        // sequence, which would otherwise have to compete with this one.
        await makeCancelled(25, { state: 'expired', authenticated_at: null });

        await service.checkAndSend(NOW);

        expect(sendMock).not.toHaveBeenCalled();
    });

    test('says nothing while an end-of-cycle cancellation is still live', async () => {
        // THE case that makes canCheckOutAgain necessary. She asked to cancel,
        // but the mandate stays `active` until it lapses — and checkout refuses
        // a live mandate with 409 ALREADY_SUBSCRIBED, so this offer could not be
        // redeemed even if she wanted it.
        await makeCancelled(25, { state: 'active', cancel_at_cycle_end: true, cancelled_at: null });

        await service.checkAndSend(NOW);

        expect(sendMock).not.toHaveBeenCalled();
    });

    test('stops the moment she re-subscribes', async () => {
        await makeCancelled(25);
        await Subscription.create({
            student_id: profileId,
            user_id: String(profileId),
            course_id: COURSE_ID,
            funnel_id: FUNNEL_ID,
            razorpay_subscription_id: 'sub_comeback',
            razorpay_plan_id: 'plan_test',
            upfront_amount_paise: 9900,
            recurring_amount_paise: 100000,
            total_count: 120,
            state: 'active',
            authenticated_at: new Date()
        } as any);

        await service.checkAndSend(NOW);

        expect(sendMock).not.toHaveBeenCalled();
    });

    test('does not send twice for the same stage', async () => {
        await makeCancelled(25);

        await service.checkAndSend(NOW);
        expect(sendMock).toHaveBeenCalledTimes(1);

        sendMock.mockClear();
        await service.checkAndSend(NOW);
        expect(sendMock).not.toHaveBeenCalled();
    });

    test('a failed send is retried rather than silently marked delivered', async () => {
        await makeCancelled(25);
        sendMock.mockResolvedValueOnce({ success: false, status: 401, message: 'IP not whitelisted', data: {} });

        await service.checkAndSend(NOW);
        expect(sendMock).toHaveBeenCalledTimes(1);

        const lead: any = await FunnelLead.findOne({ profile_id: profileId }).lean();
        expect(lead.cancel_nurture_sent).toEqual([]);

        sendMock.mockResolvedValue(ok());
        await service.checkAndSend(NOW);
        expect(sendMock).toHaveBeenCalledTimes(2);
    });

    test('leaves a long-forgotten cancellation alone', async () => {
        // Two weeks on, "still thinking it over?" is just strange.
        await makeCancelled(24 * 14);

        await service.checkAndSend(NOW);

        expect(sendMock).not.toHaveBeenCalled();
    });

    test('skips someone with no funnel lead rather than sending a half-filled message', async () => {
        await FunnelLead.deleteMany({});
        await makeCancelled(25);

        await service.checkAndSend(NOW);

        expect(sendMock).not.toHaveBeenCalled();
    });

    test('refuses to send rather than produce "your week  plan"', async () => {
        await FunnelLead.updateOne({ profile_id: profileId }, { $unset: { week: 1 } });
        await makeCancelled(25);

        await service.checkAndSend(NOW);

        expect(sendMock).not.toHaveBeenCalled();
    });
});

describe('the two sequences do not overlap', () => {
    test('a canceller is dropped by the PRE-PURCHASE sequence', async () => {
        // Without the authenticated_at clause in hasPurchased she re-enters that
        // sequence on the registration clock and is offered the same discounts
        // twice, by two automations, at two different times.
        //
        // Backdated so stage 1 is genuinely DUE: that sequence only evaluates
        // hasPurchased once a stage comes due, so a freshly-created lead would
        // pass this test without exercising the clause at all.
        await FunnelLead.collection.updateOne(
            { profile_id: profileId } as any,
            { $set: { createdAt: new Date(NOW.getTime() - HOURS(2)) } }
        );
        await makeCancelled(25);

        const nurture = (await import('@/services/BackgroundAutomation/funnelNurtureAutomation.service'))
            .FunnelNurtureAutomationService.getInstance();
        await nurture.checkAndSend(NOW);

        expect(sendMock).not.toHaveBeenCalled();
        const lead: any = await FunnelLead.findOne({ profile_id: profileId }).lean();
        expect(lead.converted_at).not.toBeNull();
    });
});

describe('Fix Pack copy and STOP', () => {
    test('C1 on its own template: name, the discounted monthly price, the offer link', async () => {
        env.msg91WaFunnelC1Template = 'funnel_c1';
        try {
            await makeCancelled(3);
            await service.checkAndSend(NOW);
            const [, template, options] = sendMock.mock.calls[0] as any[];
            expect(template).toBe('funnel_c1');
            const lead: any = await FunnelLead.findOne({ profile_id: profileId }).lean();
            expect(options.bodyValues).toEqual(['Priya', '₹900', `https://app.pregnancy101.in/f/${SLUG}/plan?d=${lead.discount_token}`]);
        } finally {
            env.msg91WaFunnelC1Template = undefined;
        }
    });

    test('someone who replied STOP gets no win-back', async () => {
        await Profile.updateOne({ _id: profileId }, { $set: { whatsapp_marketing_opt_out_at: new Date() } });
        await makeCancelled(3);
        await service.checkAndSend(NOW);
        expect(sendMock).not.toHaveBeenCalled();
    });
});
