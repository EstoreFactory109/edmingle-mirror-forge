import { describe, test, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import express from 'express';
import request from 'supertest';

/**
 * The expiring-link redirect, end to end against a real Mongo.
 *
 * This is the part short.io made untestable: when a third party enforces the
 * limit, "does the 4th click actually fail?" can only be checked by hand. Owning
 * the redirect means CI can assert it, including the concurrency guarantee.
 */

let mongo: MongoMemoryServer;
let ShortLink: typeof import('@/models/ShortLink/shortLink.model').default;
let app: express.Express;

const WEBINAR = 'https://event.webinarjam.com/k50r1k/register/xwlq7psx';
const EXPIRED_PAGE = 'https://pregnancy101.in/link-expired';

/** A real browser navigation: has a UA and asks for HTML. */
const asBrowser = (r: request.Test) =>
    r.set('User-Agent', 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0) AppleWebKit/605.1.15 Safari/604.1')
     .set('Accept', 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8');

beforeAll(async () => {
    process.env.LINK_EXPIRY_ENABLED = 'true';
    process.env.LINK_BASE_URL = 'https://app.pregnancy101.in';
    process.env.LINK_EXPIRED_URL = EXPIRED_PAGE;
    process.env.LINK_MAX_CLICKS = '3';

    mongo = await MongoMemoryServer.create();
    await mongoose.connect(mongo.getUri());

    ShortLink = (await import('@/models/ShortLink/shortLink.model')).default;
    const linkRoutes = (await import('@/routes/link/link.routes')).default;

    app = express();
    app.use('/r', linkRoutes);
}, 120000);

afterAll(async () => {
    await mongoose.disconnect();
    await mongo?.stop();
});

const makeLink = (overrides: Record<string, unknown> = {}) =>
    ShortLink.create({
        token: 'tok' + Math.random().toString(36).slice(2, 10),
        phone: '919000000001',
        original_url: WEBINAR,
        click_count: 0,
        max_clicks: 3,
        expires_at: new Date(Date.now() + 48 * 3600 * 1000),
        ...overrides
    } as any);

beforeEach(async () => {
    await ShortLink.deleteMany({});
});

describe('GET /r/:token', () => {
    test('the first three clicks redirect to the webinar, the fourth does not', async () => {
        const link = await makeLink();

        for (let i = 1; i <= 3; i++) {
            const res = await asBrowser(request(app).get(`/r/${link.token}`));
            expect(res.status).toBe(302);
            expect(res.headers.location).toBe(WEBINAR);
        }

        const fourth = await asBrowser(request(app).get(`/r/${link.token}`));
        expect(fourth.headers.location).toBe(EXPIRED_PAGE);

        const after = await ShortLink.findOne({ token: link.token }).lean() as any;
        expect(after.click_count).toBe(3); // the refused click did not increment
    });

    test('a link past its deadline refuses even with clicks left', async () => {
        const link = await makeLink({ expires_at: new Date(Date.now() - 1000), click_count: 0 });

        const res = await asBrowser(request(app).get(`/r/${link.token}`));

        expect(res.headers.location).toBe(EXPIRED_PAGE);
    });

    test('an unknown token redirects rather than falling through to a JSON 404', async () => {
        // Falling through would reach the app-level 404 and show a browser
        // {"error":"Route not found"} — nonsense for someone tapping a link.
        const res = await asBrowser(request(app).get('/r/does-not-exist'));

        expect(res.status).toBe(302);
        expect(res.headers.location).toBe(EXPIRED_PAGE);
    });

    test('a bot prefetch redirects but does NOT spend a click', async () => {
        // WhatsApp and link scanners hit the URL before any human does. With a
        // budget of 3, counting them would burn a third of it.
        const link = await makeLink();

        const res = await request(app)
            .get(`/r/${link.token}`)
            .set('User-Agent', 'facebookexternalhit/1.1');

        expect(res.status).toBe(302);
        expect(res.headers.location).toBe(WEBINAR);

        const after = await ShortLink.findOne({ token: link.token }).lean() as any;
        expect(after.click_count).toBe(0);
    });

    test('a bot cannot use an already-exhausted link', async () => {
        const link = await makeLink({ click_count: 3 });

        const res = await request(app)
            .get(`/r/${link.token}`)
            .set('User-Agent', 'facebookexternalhit/1.1');

        expect(res.headers.location).toBe(EXPIRED_PAGE);
    });

    test('ten simultaneous clicks consume exactly three', async () => {
        // The guarantee that makes the limit real. A read-then-write would let
        // all ten pass their check before any of them incremented.
        const link = await makeLink();

        const responses = await Promise.all(
            Array.from({ length: 10 }, () => asBrowser(request(app).get(`/r/${link.token}`)))
        );

        const allowed = responses.filter((r) => r.headers.location === WEBINAR);
        expect(allowed).toHaveLength(3);

        const after = await ShortLink.findOne({ token: link.token }).lean() as any;
        expect(after.click_count).toBe(3);
    });

    test('each recipient burns only their own budget', async () => {
        const mine = await makeLink({ phone: '919000000001' });
        const theirs = await makeLink({ phone: '919000000002' });

        for (let i = 0; i < 3; i++) {
            await asBrowser(request(app).get(`/r/${mine.token}`));
        }

        expect((await asBrowser(request(app).get(`/r/${mine.token}`))).headers.location).toBe(EXPIRED_PAGE);
        expect((await asBrowser(request(app).get(`/r/${theirs.token}`))).headers.location).toBe(WEBINAR);
    });

    test('is mounted ABOVE the SPA catch-all in api/server.ts', async () => {
        // api/server.ts ends with `app.use("/", staticRoutes)`, whose `router.get("*")`
        // serves index.html for every unmatched GET. Mounted below it this route
        // never runs — and because the SPA answers 200 with HTML rather than
        // erroring, the breakage is invisible to a smoke test. Asserted against
        // the source because booting the real app here would trigger dbConnect().
        const fs = await import('fs');
        const path = await import('path');
        const src = fs.readFileSync(
            path.join(process.cwd(), 'server/src/api/server.ts'),
            'utf8'
        );

        const linkMount = src.indexOf('app.use("/r"');
        const spaMount = src.indexOf('app.use("/",staticRoutes)');

        expect(linkMount).toBeGreaterThan(-1);
        expect(spaMount).toBeGreaterThan(-1);
        expect(linkMount).toBeLessThan(spaMount);
    });

    test('records who clicked, so a leak is attributable', async () => {
        const link = await makeLink({ phone: '919876543210' });

        await asBrowser(request(app).get(`/r/${link.token}`));

        const after = await ShortLink.findOne({ token: link.token }).lean() as any;
        expect(after.phone).toBe('919876543210');
        expect(after.last_clicked_at).toBeInstanceOf(Date);
    });
});
