import { describe, test, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';

/**
 * The nurture discount on the money path.
 *
 * Written adversarially on purpose: this decides what a customer is charged, so
 * the cases that matter most are the ones where it must REFUSE. A discount that
 * fails to apply costs one sale; a discount that applies when it should not
 * leaks money on every order and is far harder to notice.
 *
 * Real Mongo rather than mocks, because the behaviour under test is the lookup.
 */

let mongo: MongoMemoryServer;
let FunnelLead: typeof import('@/models/Funnel/funnelLead.model').default;
let resolveNurtureDiscount: typeof import('@/services/Funnel/nurtureDiscount').resolveNurtureDiscount;

const LIST_PAISE = 100000; // ₹1000/month — the offer discounts the MONTHLY price
const BUYER = new mongoose.Types.ObjectId();
const SOMEONE_ELSE = new mongoose.Types.ObjectId();

beforeAll(async () => {
    mongo = await MongoMemoryServer.create();
    await mongoose.connect(mongo.getUri());
    FunnelLead = (await import('@/models/Funnel/funnelLead.model')).default;
    resolveNurtureDiscount = (await import('@/services/Funnel/nurtureDiscount')).resolveNurtureDiscount;
}, 120000);

afterAll(async () => {
    await mongoose.disconnect();
    await mongo?.stop();
});

beforeEach(async () => {
    await FunnelLead.deleteMany({});
});

const makeLead = (overrides: Record<string, unknown> = {}) =>
    FunnelLead.create({
        profile_id: BUYER,
        funnel_slug: 'prenatal-onwards-program',
        is_new_account: true,
        discount_token: 'tok-valid',
        discount_percent: 10,
        discount_expires_at: new Date(Date.now() + 60 * 60 * 1000),
        ...overrides
    } as any);

describe('applies a genuine offer', () => {
    test('10% off ₹1000/month is ₹900/month', async () => {
        await makeLead();

        const result = await resolveNurtureDiscount('tok-valid', String(BUYER), LIST_PAISE);

        expect(result?.percent).toBe(10);
        expect(result?.discountedPaise).toBe(90000);
    });

    test('20% off ₹1000/month is ₹800/month', async () => {
        await makeLead({ discount_percent: 20 });

        const result = await resolveNurtureDiscount('tok-valid', String(BUYER), LIST_PAISE);

        expect(result?.discountedPaise).toBe(80000);
    });

    test('rounds to whole paise', async () => {
        await makeLead({ discount_percent: 10 });

        const result = await resolveNurtureDiscount('tok-valid', String(BUYER), 9999);

        expect(Number.isInteger(result?.discountedPaise)).toBe(true);
        expect(result?.discountedPaise).toBe(8999);
    });
});

describe('refuses — each of these would otherwise leak money', () => {
    test('no token means full price', async () => {
        expect(await resolveNurtureDiscount(undefined, String(BUYER), LIST_PAISE)).toBeNull();
        expect(await resolveNurtureDiscount('', String(BUYER), LIST_PAISE)).toBeNull();
        expect(await resolveNurtureDiscount('   ', String(BUYER), LIST_PAISE)).toBeNull();
    });

    test('an invented token is not a discount', async () => {
        await makeLead();

        expect(await resolveNurtureDiscount('tok-made-up', String(BUYER), LIST_PAISE)).toBeNull();
    });

    test('a FORWARDED link does not work for someone else', async () => {
        // The whole reason the offer is bound to a person: otherwise one
        // screenshot in a WhatsApp group is a public discount code.
        await makeLead();

        expect(await resolveNurtureDiscount('tok-valid', String(SOMEONE_ELSE), LIST_PAISE)).toBeNull();
    });

    test('an expired offer is refused, which is what makes the copy true', async () => {
        // The message promised "valid the next 24 hours" / "expires tonight".
        await makeLead({ discount_expires_at: new Date(Date.now() - 1000) });

        expect(await resolveNurtureDiscount('tok-valid', String(BUYER), LIST_PAISE)).toBeNull();
    });

    test('an offer with no deadline is refused rather than treated as forever', async () => {
        await makeLead({ discount_expires_at: null });

        expect(await resolveNurtureDiscount('tok-valid', String(BUYER), LIST_PAISE)).toBeNull();
    });

    test('an anonymous checkout gets no discount', async () => {
        await makeLead();

        expect(await resolveNurtureDiscount('tok-valid', undefined, LIST_PAISE)).toBeNull();
    });

    test('a nonsense percent cannot make the order free', async () => {
        await makeLead({ discount_percent: 100 });
        expect(await resolveNurtureDiscount('tok-valid', String(BUYER), LIST_PAISE)).toBeNull();

        await FunnelLead.updateOne({ discount_token: 'tok-valid' }, { $set: { discount_percent: 0 } });
        expect(await resolveNurtureDiscount('tok-valid', String(BUYER), LIST_PAISE)).toBeNull();
    });
});

describe('the price never goes up or negative', () => {
    test('a discounted price is always below list and above zero', async () => {
        for (const percent of [10, 20]) {
            await FunnelLead.deleteMany({});
            await makeLead({ discount_percent: percent });
            const result = await resolveNurtureDiscount('tok-valid', String(BUYER), LIST_PAISE);
            expect(result!.discountedPaise).toBeLessThan(LIST_PAISE);
            expect(result!.discountedPaise).toBeGreaterThan(0);
        }
    });
});
