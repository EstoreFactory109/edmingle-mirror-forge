import { describe, test, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';

/**
 * The day-2 free-bonus cron end to end against a real Mongo, with only MSG91
 * stubbed.
 *
 * The one thing worth proving carefully here is the opposite of the other two
 * funnel sequences: this one must fire EVEN IF she has already cancelled —
 * that is the whole point of it being a thank-you rather than a sales message,
 * and the easiest way to break it is to accidentally reuse a "still live"
 * guard copied from the cancel-nurture automation next to it.
 */

let mongo: MongoMemoryServer;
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
const FUNNEL_ID = new mongoose.Types.ObjectId();
const ok = () => ({ success: true, status: 200, message: 'sent', data: {} });
const HOURS = (n: number) => n * 60 * 60 * 1000;

let profileId: mongoose.Types.ObjectId;

beforeAll(async () => {
    process.env.MSG91_WA_FUNNEL_BONUS_TEMPLATE = 'funnel_bonus_template';

    mongo = await MongoMemoryServer.create();
    await mongoose.connect(mongo.getUri());

    Profile = (await import('@/models/Profile/profile.model')).default;
    Subscription = (await import('@/models/Payments/subscription.model')).default;

    const mod = await import('@/services/BackgroundAutomation/funnelBonusAutomation.service');
    service = mod.FunnelBonusAutomationService.getInstance();
}, 120000);

afterAll(async () => {
    await mongoose.disconnect();
    await mongo?.stop();
});

const seed = async () => {
    await Promise.all([Profile.deleteMany({}), Subscription.deleteMany({})]);

    profileId = new mongoose.Types.ObjectId();
    await Profile.create({
        _id: profileId, first_name: 'Priya',
        email: 'priya.bonus@funnel.pregnancy101.invalid',
        phone: '919000000001', role: 'student', signup_source: 'funnel', verified: false
    } as any);
};

/**
 * Every run happens at 7 PM IST tomorrow. The bonus is B3 — 6 PM on day 2 of
 * the demo week (day 1 = the day she paid) — so the clock time matters, not
 * just the hours elapsed.
 */
const NOW = (() => {
    const istDay = Math.floor((Date.now() + 5.5 * 3600e3) / 864e5) + 1;
    return new Date(istDay * 864e5 - 5.5 * 3600e3 + 19 * 3600e3);
})();

/** A funnel subscription authenticated `hoursAgo` before NOW, otherwise untouched. */
const makeSub = (hoursAgo: number, overrides: Record<string, unknown> = {}) =>
    Subscription.create({
        student_id: profileId, user_id: String(profileId), course_id: COURSE_ID, funnel_id: FUNNEL_ID,
        razorpay_subscription_id: `sub_${new mongoose.Types.ObjectId()}`, razorpay_plan_id: 'plan_test',
        upfront_amount_paise: 9900, recurring_amount_paise: 100000, total_count: 5,
        state: 'authenticated',
        authenticated_at: new Date(NOW.getTime() - HOURS(hoursAgo)),
        ...overrides
    } as any);

beforeEach(async () => {
    sendMock.mockReset();
    sendMock.mockResolvedValue(ok());
    await seed();
});

describe('fires at the right time', () => {
    test('nothing before 6 PM on day 2', async () => {
        // Paid half an hour ago, at 6:30 PM: day 2 is tomorrow.
        await makeSub(0.5);

        await service.checkAndSend(NOW);

        expect(sendMock).not.toHaveBeenCalled();
    });

    test('sends from 6 PM on day 2', async () => {
        await makeSub(49);

        await service.checkAndSend(NOW);

        expect(sendMock).toHaveBeenCalledTimes(1);
        const [phone, template, options] = sendMock.mock.calls[0] as any[];
        expect(phone).toBe('919000000001');
        expect(template).toBe('funnel_bonus_template');
        expect(options.bodyValues).toEqual(['Priya']);
    });

    test('never sends twice for the same subscription', async () => {
        await makeSub(49);

        await service.checkAndSend(NOW);
        expect(sendMock).toHaveBeenCalledTimes(1);

        sendMock.mockClear();
        await service.checkAndSend(NOW);
        expect(sendMock).not.toHaveBeenCalled();
    });

    test('leaves a very old, never-picked-up subscription alone', async () => {
        // A worker outage or the feature switching on late must not send a
        // "day 2" bonus a week after she paid.
        await makeSub(24 * 10);

        await service.checkAndSend(NOW);

        expect(sendMock).not.toHaveBeenCalled();
    });
});

describe('the defining behaviour: fires regardless of what happened after payment', () => {
    test('still sends after she has cancelled', async () => {
        await makeSub(49, {
            state: 'cancelled',
            cancelled_at: new Date(NOW.getTime() - HOURS(48)),
            cancel_requested_at: new Date(NOW.getTime() - HOURS(48))
        });

        await service.checkAndSend(NOW);

        expect(sendMock).toHaveBeenCalledTimes(1);
    });

    test('still sends after the mandate halted', async () => {
        await makeSub(49, { state: 'halted' });

        await service.checkAndSend(NOW);

        expect(sendMock).toHaveBeenCalledTimes(1);
    });

    test('still sends once she is paying monthly (completed/active cases)', async () => {
        await makeSub(49, { state: 'active', last_charge_at: new Date(), paid_count: 1 });

        await service.checkAndSend(NOW);

        expect(sendMock).toHaveBeenCalledTimes(1);
    });

    test('does not require a FunnelLead to exist', async () => {
        // Unlike the nurture/cancel-nurture messages, this one carries no
        // per-person content — nothing here depends on quiz answers.
        await makeSub(49);

        await service.checkAndSend(NOW);

        expect(sendMock).toHaveBeenCalledTimes(1);
    });
});

describe('scope', () => {
    test('a subscription with no funnel_id is never a candidate', async () => {
        await makeSub(49, { funnel_id: null });

        await service.checkAndSend(NOW);

        expect(sendMock).not.toHaveBeenCalled();
    });

    test('skips a profile with no phone rather than throwing', async () => {
        await Profile.updateOne({ _id: profileId }, { $unset: { phone: 1 } });
        await makeSub(49);

        await service.checkAndSend(NOW);

        expect(sendMock).not.toHaveBeenCalled();
    });
});

describe('failure handling', () => {
    test('a failed send is retried, not marked as sent', async () => {
        await makeSub(49);
        sendMock.mockResolvedValueOnce({ success: false, status: 401, message: 'IP not whitelisted', data: {} });

        await service.checkAndSend(NOW);
        expect(sendMock).toHaveBeenCalledTimes(1);

        const sub: any = await Subscription.findOne({ student_id: profileId }).lean();
        expect(sub.free_bonus_sent_at).toBeNull();

        sendMock.mockResolvedValue(ok());
        await service.checkAndSend(NOW);
        expect(sendMock).toHaveBeenCalledTimes(2);
    });
});

describe('disabled without a template', () => {
    test('stays quiet if the template is unset', async () => {
        // `env` is a plain object built once from process.env at import time,
        // so mutating process.env after the fact has no effect — the live
        // object itself has to be flipped. Deliberately not vi.resetModules():
        // re-importing this service would re-require the Subscription/Profile
        // models too, and mongoose throws OverwriteModelError on a model
        // registered twice against the same connection.
        const { env } = await import('@/config/configurations');
        const saved = env.msg91WaFunnelBonusTemplate;
        (env as any).msg91WaFunnelBonusTemplate = undefined;

        try {
            await makeSub(49);
            await service.checkAndSend(NOW);
            expect(sendMock).not.toHaveBeenCalled();
        } finally {
            (env as any).msg91WaFunnelBonusTemplate = saved;
        }
    });
});

describe('day 2, 6 PM', () => {
    test('paid late at night: still day 2 of HER week, not 48 hours later', async () => {
        // Paid at 11 PM the day before yesterday: day 2 was yesterday at 6 PM.
        await makeSub(44);
        await service.checkAndSend(NOW);
        expect(sendMock).toHaveBeenCalledTimes(1);
    });

    test('missed its evening: still goes on day 3, but not after that', async () => {
        await makeSub(49);
        await service.checkAndSend(new Date(NOW.getTime() + 14 * 3600e3)); // 9 AM the next day = day 4
        expect(sendMock).not.toHaveBeenCalled();
        await service.checkAndSend(NOW); // 7 PM on day 3
        expect(sendMock).toHaveBeenCalledTimes(1);
    });
});
