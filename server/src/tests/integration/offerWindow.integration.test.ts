import { describe, test, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';

/**
 * The offer window, end to end: 10% for 24 hours, then 20% for 24 hours, then
 * the original price.
 *
 * This walks the real automation and the real checkout resolver together,
 * because the promise in the copy spans both: the cron decides when an offer
 * starts and how long it lasts, and the resolver is what refuses it afterwards.
 * Testing either alone would leave the actual guarantee unproven.
 *
 * "Valid the next 24 hours" is a claim we make to a customer in writing. These
 * tests are what make it true rather than decorative.
 */

let mongo: MongoMemoryServer;
let FunnelLead: typeof import('@/models/Funnel/funnelLead.model').default;
let Funnel: typeof import('@/models/Funnel/funnel.model').default;
let Profile: typeof import('@/models/Profile/profile.model').default;
let Subscription: typeof import('@/models/Payments/subscription.model').default;
let resolveNurtureDiscount: typeof import('@/services/Funnel/nurtureDiscount').resolveNurtureDiscount;
let service: any;

const sendMock = vi.hoisted(() => vi.fn());
vi.mock('@/services/Msg91/sendMsg91Otp.service', () => ({ sendMsg91WaTemplate: sendMock }));
vi.mock('@/services/Funnel/funnelNurture', async (importOriginal) => {
    const actual: any = await importOriginal();
    return { ...actual, isWithinSendWindow: () => true };
});

const COURSE_ID = new mongoose.Types.ObjectId();
const FUNNEL_ID = new mongoose.Types.ObjectId();
const SLUG = 'prenatal-onwards-program';
const MONTHLY = 100000; // ₹1000/month, the price the discount applies to
const HOURS = (n: number) => n * 60 * 60 * 1000;
// Noon IST TODAY, not a fixed date. The stage timing wants midday, but the
// checkout resolver checks the offer against the real clock, so a fixed date
// made these tests fail for good once it was a day in the past. Today's noon
// keeps both true: the offer (valid to the end of today IST, or 24 hours) is
// still live whenever the suite runs.
const NOW = (() => {
    const istToday = new Date(Date.now() + 5.5 * 60 * 60 * 1000).toISOString().slice(0, 10);
    return new Date(`${istToday}T12:00:00+05:30`);
})();
const ok = () => ({ success: true, status: 200, message: 'sent', data: {} });

let profileId: mongoose.Types.ObjectId;

beforeAll(async () => {
    process.env.MSG91_WA_FUNNEL_NURTURE_2_TEMPLATE = 'funnel_nurture_2';
    process.env.MSG91_WA_FUNNEL_NURTURE_3_TEMPLATE = 'funnel_nurture_3';
    process.env.LINK_BASE_URL = 'https://app.pregnancy101.in';

    mongo = await MongoMemoryServer.create();
    await mongoose.connect(mongo.getUri());

    FunnelLead = (await import('@/models/Funnel/funnelLead.model')).default;
    Funnel = (await import('@/models/Funnel/funnel.model')).default;
    Profile = (await import('@/models/Profile/profile.model')).default;
    Subscription = (await import('@/models/Payments/subscription.model')).default;
    resolveNurtureDiscount = (await import('@/services/Funnel/nurtureDiscount')).resolveNurtureDiscount;

    service = (await import('@/services/BackgroundAutomation/funnelCancelNurtureAutomation.service'))
        .FunnelCancelNurtureAutomationService.getInstance();
}, 120000);

afterAll(async () => {
    await mongoose.disconnect();
    await mongo?.stop();
});

/** The token that was just put in front of her, read off the sent message. */
const tokenFromLastSend = () => {
    const [, , options] = sendMock.mock.calls[sendMock.mock.calls.length - 1] as any[];
    return new URL(options.bodyValues[options.bodyValues.length - 1]).searchParams.get('d') as string;
};

/** Moves the live offer's deadline into the past, as real time would. */
const letTheOfferLapse = async () => {
    await FunnelLead.updateOne(
        { profile_id: profileId },
        { $set: { discount_expires_at: new Date(Date.now() - 1000) } }
    );
};

const seed = async () => {
    await Promise.all([
        FunnelLead.deleteMany({}), Funnel.deleteMany({}),
        Profile.deleteMany({}), Subscription.deleteMany({})
    ]);

    profileId = new mongoose.Types.ObjectId();
    await Profile.create({
        _id: profileId, first_name: 'Priya',
        email: 'priya.offer@funnel.pregnancy101.invalid',
        phone: '919000000001', role: 'student', signup_source: 'funnel', verified: false
    } as any);

    await (Funnel as any).collection.insertOne({
        _id: FUNNEL_ID, slug: SLUG, course_id: COURSE_ID, status: 'published'
    });

    await FunnelLead.create({
        profile_id: profileId, funnel_slug: SLUG, is_new_account: true,
        week: 30, main_concern: 'back_hip_pain'
    } as any);

    await Subscription.create({
        student_id: profileId, user_id: String(profileId), course_id: COURSE_ID, funnel_id: FUNNEL_ID,
        razorpay_subscription_id: `sub_${new mongoose.Types.ObjectId()}`, razorpay_plan_id: 'plan_test',
        upfront_amount_paise: 9900, recurring_amount_paise: MONTHLY, total_count: 120,
        state: 'cancelled',
        authenticated_at: new Date(NOW.getTime() - HOURS(26)),
        cancel_requested_at: new Date(NOW.getTime() - HOURS(25)),
        last_charge_at: null, paid_count: 0
    } as any);
};

beforeEach(async () => {
    sendMock.mockReset();
    sendMock.mockResolvedValue(ok());
    await seed();
});

describe('the 10% offer lives for 24 hours and no longer', () => {
    test('it discounts while it is live', async () => {
        await service.checkAndSend(NOW);
        const token = tokenFromLastSend();

        const result = await resolveNurtureDiscount(token, String(profileId), MONTHLY);

        expect(result?.percent).toBe(10);
        expect(result?.discountedPaise).toBe(90000); // ₹900
    });

    test('the SAME link charges full price once the 24 hours are up', async () => {
        await service.checkAndSend(NOW);
        const token = tokenFromLastSend();

        await letTheOfferLapse();

        // Null means "no discount", i.e. the original ₹1000.
        expect(await resolveNurtureDiscount(token, String(profileId), MONTHLY)).toBeNull();
    });
});

describe('then the 20% offer, for its own 24 hours', () => {
    /** Sends stage 2, lets it lapse, then sends stage 3. Returns both tokens. */
    const advanceToSecondOffer = async () => {
        await service.checkAndSend(NOW);
        const first = tokenFromLastSend();

        // A day passes: the first offer lapses and the gap before the next
        // message is satisfied.
        await letTheOfferLapse();
        await FunnelLead.updateOne(
            { profile_id: profileId },
            { $set: { cancel_nurture_last_sent_at: new Date(NOW.getTime() - HOURS(25)) } }
        );
        await Subscription.updateOne(
            { student_id: profileId },
            { $set: { cancel_requested_at: new Date(NOW.getTime() - HOURS(49)) } }
        );

        await service.checkAndSend(NOW);
        return { first, second: tokenFromLastSend() };
    };

    test('it discounts by 20% while it is live', async () => {
        const { second } = await advanceToSecondOffer();

        const result = await resolveNurtureDiscount(second, String(profileId), MONTHLY);

        expect(result?.percent).toBe(20);
        expect(result?.discountedPaise).toBe(80000); // ₹800
    });

    test('the expired 10% link does NOT come back to life', async () => {
        // Both messages are in her chat history. Scrolling up to the older one
        // must not reopen an offer that has already closed.
        const { first } = await advanceToSecondOffer();

        expect(await resolveNurtureDiscount(first, String(profileId), MONTHLY)).toBeNull();
    });

    test('the older link cannot be used to claim the NEWER discount either', async () => {
        const { first, second } = await advanceToSecondOffer();

        expect(first).not.toBe(second);
        expect(await resolveNurtureDiscount(first, String(profileId), MONTHLY)).toBeNull();
    });
});

describe('after both windows close, she pays the original price', () => {
    test('every link she holds charges full price', async () => {
        const { first, second } = await (async () => {
            await service.checkAndSend(NOW);
            const a = tokenFromLastSend();
            await letTheOfferLapse();
            await FunnelLead.updateOne({ profile_id: profileId }, { $set: { cancel_nurture_last_sent_at: new Date(NOW.getTime() - HOURS(25)) } });
            await Subscription.updateOne({ student_id: profileId }, { $set: { cancel_requested_at: new Date(NOW.getTime() - HOURS(49)) } });
            await service.checkAndSend(NOW);
            const b = tokenFromLastSend();
            await letTheOfferLapse();
            return { first: a, second: b };
        })();

        expect(await resolveNurtureDiscount(first, String(profileId), MONTHLY)).toBeNull();
        expect(await resolveNurtureDiscount(second, String(profileId), MONTHLY)).toBeNull();
    });

    test('and nothing further is ever sent', async () => {
        await service.checkAndSend(NOW);
        await letTheOfferLapse();
        await FunnelLead.updateOne({ profile_id: profileId }, { $set: { cancel_nurture_last_sent_at: new Date(NOW.getTime() - HOURS(25)) } });
        await Subscription.updateOne({ student_id: profileId }, { $set: { cancel_requested_at: new Date(NOW.getTime() - HOURS(49)) } });
        await service.checkAndSend(NOW);
        expect(sendMock).toHaveBeenCalledTimes(2);

        // A third run, with every clock long past, must stay silent.
        sendMock.mockClear();
        await FunnelLead.updateOne({ profile_id: profileId }, { $set: { cancel_nurture_last_sent_at: new Date(NOW.getTime() - HOURS(50)) } });
        await service.checkAndSend(NOW);
        expect(sendMock).not.toHaveBeenCalled();
    });
});
