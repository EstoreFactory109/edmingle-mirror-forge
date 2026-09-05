import { describe, test, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';

/**
 * Minting: the per-recipient guarantee, reuse, and fail-open.
 *
 * Uses a real Mongo rather than mocks because the behaviour under test IS the
 * queries — the reuse lookup and the unique-token constraint.
 */

let mongo: MongoMemoryServer;
let ShortLink: typeof import('@/models/ShortLink/shortLink.model').default;
let mintForRecipients: typeof import('@/services/WebinarLink/webinarLink.service').mintForRecipients;
let isLinkExpiryConfigured: typeof import('@/services/WebinarLink/webinarLink.service').isLinkExpiryConfigured;

const WEBINAR = 'https://event.webinarjam.com/k50r1k/register/xwlq7psx';
const OTHER_WEBINAR = 'https://event.webinarjam.com/k50r1k/register/6mnk54ag';
const PHONES = ['919000000001', '919000000002'];

beforeAll(async () => {
    process.env.LINK_EXPIRY_ENABLED = 'true';
    process.env.LINK_BASE_URL = 'https://app.pregnancy101.in';
    process.env.LINK_MAX_CLICKS = '3';
    process.env.LINK_TTL_HOURS = '48';
    process.env.LINK_REUSE_HOURS = '1';

    mongo = await MongoMemoryServer.create();
    await mongoose.connect(mongo.getUri());

    ShortLink = (await import('@/models/ShortLink/shortLink.model')).default;
    const mod = await import('@/services/WebinarLink/webinarLink.service');
    mintForRecipients = mod.mintForRecipients;
    isLinkExpiryConfigured = mod.isLinkExpiryConfigured;
}, 120000);

afterAll(async () => {
    await mongoose.disconnect();
    await mongo?.stop();
});

beforeEach(async () => {
    await ShortLink.deleteMany({});
});

describe('minting', () => {
    test('gives each recipient their own distinct token', async () => {
        const result = await mintForRecipients(PHONES, WEBINAR);

        expect(result.size).toBe(2);
        const tokens = PHONES.map((p) => result.get(p)!.token);
        expect(new Set(tokens).size).toBe(2);
    });

    test('builds the URL from LINK_BASE_URL', async () => {
        const result = await mintForRecipients([PHONES[0]], WEBINAR);
        const link = result.get(PHONES[0])!;

        expect(link.url).toBe(`https://app.pregnancy101.in/r/${link.token}`);
    });

    test('persists the click budget and deadline', async () => {
        await mintForRecipients([PHONES[0]], WEBINAR);

        const row = await ShortLink.findOne({ phone: PHONES[0] }).lean() as any;
        expect(row.click_count).toBe(0);
        expect(row.max_clicks).toBe(3);
        expect(row.original_url).toBe(WEBINAR);
        expect(row.expires_at.getTime()).toBeGreaterThan(Date.now() + 47 * 3600 * 1000);
        expect(row.expires_at.getTime()).toBeLessThan(Date.now() + 49 * 3600 * 1000);
    });

    test('tokens are URL-safe', async () => {
        const result = await mintForRecipients(PHONES, WEBINAR);

        for (const p of PHONES) {
            expect(result.get(p)!.token).toMatch(/^[A-Za-z0-9_-]+$/);
        }
    });

    test('collapses a duplicated phone number to one link', async () => {
        const result = await mintForRecipients([PHONES[0], PHONES[0]], WEBINAR);

        expect(await ShortLink.countDocuments({})).toBe(1);
        expect(result.get(PHONES[0])).toBeDefined();
    });

    test('normalises phone formatting so reuse cannot miss', async () => {
        await mintForRecipients(['+91 90000-00001'], WEBINAR);

        const row = await ShortLink.findOne({}).lean() as any;
        expect(row.phone).toBe('919000000001');
    });
});

describe('reuse', () => {
    test('returns the same token for the same recipient and webinar', async () => {
        const first = await mintForRecipients([PHONES[0]], WEBINAR);
        const second = await mintForRecipients([PHONES[0]], WEBINAR);

        expect(second.get(PHONES[0])!.token).toBe(first.get(PHONES[0])!.token);
        expect(await ShortLink.countDocuments({})).toBe(1);
    });

    test('reuses an EXHAUSTED token, so the budget is per recipient per webinar', async () => {
        // This is the point of the whole reuse rule: the 30- and 15-minute
        // reminders must not hand out 3 fresh clicks each.
        const first = await mintForRecipients([PHONES[0]], WEBINAR);
        const token = first.get(PHONES[0])!.token;
        await ShortLink.updateOne({ token }, { $set: { click_count: 3 } });

        const second = await mintForRecipients([PHONES[0]], WEBINAR);

        expect(second.get(PHONES[0])!.token).toBe(token);
        expect(await ShortLink.countDocuments({})).toBe(1);
    });

    test('does NOT reuse a token minted before the reuse window', async () => {
        // The bug this fixes: one webinar_link is shared by 14 schedules, so
        // reusing for the link's full 48h lifetime gave a student ONE 3-click
        // budget across every session in two days. A later class must mint fresh.
        const first = await mintForRecipients([PHONES[0]], WEBINAR);
        const token = first.get(PHONES[0])!.token;
        // Still well inside its 48h lifetime, but older than the 1h reuse window.
        // Mongoose marks createdAt immutable under `timestamps`, so go via the driver.
        await ShortLink.collection.updateOne({ token }, { $set: { createdAt: new Date(Date.now() - 2 * 3600 * 1000) } });

        const second = await mintForRecipients([PHONES[0]], WEBINAR);

        expect(second.get(PHONES[0])!.token).not.toBe(token);
        // The old one is untouched and still valid until its own deadline.
        const old: any = await ShortLink.findOne({ token }).lean();
        expect(old).not.toBeNull();
    });

    test('DOES reuse within the window, so a class\'s two reminders share a budget', async () => {
        const first = await mintForRecipients([PHONES[0]], WEBINAR);
        const token = first.get(PHONES[0])!.token;
        // 15 minutes later — the gap between the 30- and 15-minute reminders.
        await ShortLink.collection.updateOne({ token }, { $set: { createdAt: new Date(Date.now() - 15 * 60 * 1000) } });

        const second = await mintForRecipients([PHONES[0]], WEBINAR);

        expect(second.get(PHONES[0])!.token).toBe(token);
    });

    test('does NOT reuse a token past its deadline', async () => {
        const first = await mintForRecipients([PHONES[0]], WEBINAR);
        const token = first.get(PHONES[0])!.token;
        await ShortLink.updateOne({ token }, { $set: { expires_at: new Date(Date.now() - 1000) } });

        const second = await mintForRecipients([PHONES[0]], WEBINAR);

        expect(second.get(PHONES[0])!.token).not.toBe(token);
    });

    test('does not cross webinars', async () => {
        const a = await mintForRecipients([PHONES[0]], WEBINAR);
        const b = await mintForRecipients([PHONES[0]], OTHER_WEBINAR);

        expect(b.get(PHONES[0])!.token).not.toBe(a.get(PHONES[0])!.token);
    });

    test('mints only for the recipients who need one', async () => {
        await mintForRecipients([PHONES[0]], WEBINAR);

        const result = await mintForRecipients(PHONES, WEBINAR);

        expect(result.size).toBe(2);
        expect(await ShortLink.countDocuments({})).toBe(2);
    });
});

describe('fail-open', () => {
    test('returns an empty map when no phone number is usable', async () => {
        const result = await mintForRecipients(['', '   '], WEBINAR);

        expect(result.size).toBe(0);
        expect(await ShortLink.countDocuments({})).toBe(0);
    });

    test('returns an empty map with no webinar URL', async () => {
        expect((await mintForRecipients(PHONES, '')).size).toBe(0);
    });

    test('isLinkExpiryConfigured reflects the env', () => {
        expect(isLinkExpiryConfigured()).toBe(true);
    });
});
