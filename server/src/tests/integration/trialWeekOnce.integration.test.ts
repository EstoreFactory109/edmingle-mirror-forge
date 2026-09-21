import { describe, test, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';

/**
 * The trial week is sold once per student per course.
 *
 * Written adversarially, like the nurture discount tests, because this decides
 * whether someone is charged ₹99 a second time for a week she already owns —
 * usually while she is still inside it. Every case here is either "she has
 * paid, so charge nothing" or "she has not, so charge normally"; getting the
 * second one wrong gives the product away, and the first one takes money for
 * something already delivered.
 */

let mongo: MongoMemoryServer;
let Subscription: typeof import('@/models/Payments/subscription.model').default;
let findPaidTrialWeek: typeof import('@/services/Payments/trialWeek').findPaidTrialWeek;
let hasPaidTrialWeek: typeof import('@/services/Payments/trialWeek').hasPaidTrialWeek;
let reactivationFirstDebitAt: typeof import('@/services/Payments/trialWeek').reactivationFirstDebitAt;

const STUDENT = new mongoose.Types.ObjectId();
const OTHER_STUDENT = new mongoose.Types.ObjectId();
const COURSE = new mongoose.Types.ObjectId();
const OTHER_COURSE = new mongoose.Types.ObjectId();
const DAYS = (n: number) => n * 24 * 60 * 60 * 1000;

beforeAll(async () => {
    mongo = await MongoMemoryServer.create();
    await mongoose.connect(mongo.getUri());
    Subscription = (await import('@/models/Payments/subscription.model')).default;
    const mod = await import('@/services/Payments/trialWeek');
    findPaidTrialWeek = mod.findPaidTrialWeek;
    hasPaidTrialWeek = mod.hasPaidTrialWeek;
    reactivationFirstDebitAt = mod.reactivationFirstDebitAt;
}, 120000);

afterAll(async () => {
    await mongoose.disconnect();
    await mongo?.stop();
});

beforeEach(async () => {
    await Subscription.deleteMany({});
});

const makeSub = (overrides: Record<string, unknown> = {}) =>
    Subscription.create({
        student_id: STUDENT,
        user_id: String(STUDENT),
        course_id: COURSE,
        razorpay_subscription_id: `sub_${new mongoose.Types.ObjectId()}`,
        razorpay_plan_id: 'plan_test',
        upfront_amount_paise: 9900,
        recurring_amount_paise: 100000,
        total_count: 120,
        state: 'cancelled',
        authenticated_at: new Date(Date.now() - DAYS(2)),
        start_at: new Date(Date.now() + DAYS(5)),
        ...overrides
    } as any);

describe('she has already paid — charge nothing', () => {
    test('a cancelled mandate she authorised still counts as paid', async () => {
        await makeSub();

        expect(await hasPaidTrialWeek(STUDENT, COURSE)).toBe(true);
    });

    test('so does a halted one — the money moved either way', async () => {
        await makeSub({ state: 'halted' });

        expect(await hasPaidTrialWeek(STUDENT, COURSE)).toBe(true);
    });

    test('and an expired one, long after her access lapsed', async () => {
        await makeSub({ state: 'expired', authenticated_at: new Date(Date.now() - DAYS(90)) });

        expect(await hasPaidTrialWeek(STUDENT, COURSE)).toBe(true);
    });

    test('it reports the ORIGINAL first-debit date, not a later attempt', async () => {
        const original = new Date(Date.now() + DAYS(5));
        await makeSub({ authenticated_at: new Date(Date.now() - DAYS(10)), start_at: original });
        await makeSub({ authenticated_at: new Date(Date.now() - DAYS(1)), start_at: new Date(Date.now() + DAYS(30)) });

        const found: any = await findPaidTrialWeek(STUDENT, COURSE);

        expect(new Date(found.start_at).toISOString()).toBe(original.toISOString());
    });
});

describe('she has NOT paid — charge normally', () => {
    test('a mandate that was never authorised is not a payment', async () => {
        // She opened checkout and abandoned it. Nothing was collected.
        await makeSub({ state: 'created', authenticated_at: null });

        expect(await hasPaidTrialWeek(STUDENT, COURSE)).toBe(false);
    });

    test('a zero-upfront mandate does not consume the trial week', async () => {
        // This is what a REACTIVATION looks like. Without the upfront > 0 clause
        // the first reactivation would mark the trial as paid by itself, which
        // is circular but harmless — and would then hide a genuine first
        // purchase on another course path.
        await makeSub({ upfront_amount_paise: 0 });

        expect(await hasPaidTrialWeek(STUDENT, COURSE)).toBe(false);
    });

    test('it is per course', async () => {
        await makeSub();

        expect(await hasPaidTrialWeek(STUDENT, OTHER_COURSE)).toBe(false);
    });

    test('it is per student — one person paying does not free the week for another', async () => {
        await makeSub();

        expect(await hasPaidTrialWeek(OTHER_STUDENT, COURSE)).toBe(false);
    });

    test('an anonymous visitor is charged the normal price', async () => {
        await makeSub();

        expect(await hasPaidTrialWeek(null, COURSE)).toBe(false);
        expect(await hasPaidTrialWeek(STUDENT, null)).toBe(false);
    });
});

describe('when the restarted plan is first debited', () => {
    const NOW = new Date('2026-09-19T12:00:00.000Z');

    test('on her ORIGINAL debit date when that is still ahead', async () => {
        // She is inside the week she paid for. Billing simply resumes on the day
        // the original disclosure promised — she gets no second free week.
        const original = new Date('2026-09-25T12:00:00.000Z');

        expect(reactivationFirstDebitAt(original, 1, NOW).toISOString()).toBe(original.toISOString());
    });

    test('never in the past — a lapsed week is floored to the minimum lead', async () => {
        const original = new Date('2026-08-01T12:00:00.000Z');

        const result = reactivationFirstDebitAt(original, 1, NOW);

        expect(result.getTime()).toBe(NOW.getTime() + DAYS(1));
    });

    test('the floor also covers a debit date that is imminent', async () => {
        // UPI Autopay needs a pre-debit notification before it can charge, so a
        // start date hours away is rejected or silently fails.
        const almostNow = new Date(NOW.getTime() + 60 * 60 * 1000);

        const result = reactivationFirstDebitAt(almostNow, 1, NOW);

        expect(result.getTime()).toBe(NOW.getTime() + DAYS(1));
    });

    test('a missing original date still yields a valid future date', async () => {
        expect(reactivationFirstDebitAt(null, 1, NOW).getTime()).toBe(NOW.getTime() + DAYS(1));
    });
});
