import { describe, test, expect, beforeAll, afterAll } from 'vitest';
import express, { type Express } from 'express';
import request from 'supertest';

/**
 * OTP rate limiting — ISOLATED integration test.
 *
 * The shared route suites disable these limiters (one in-process app plus a
 * per-IP counter makes unrelated tests fail each other), so this file exists to
 * prove they are real. It builds its own tiny app, with the test skip switched
 * off, and drives the limiter directly.
 *
 * Why this matters: for a funnel account a WhatsApp OTP is the only credential
 * that exists. Unthrottled, a 6-digit code is ~10^6 guesses.
 */

let app: Express;
let savedNodeEnv: string | undefined;
let savedVitest: string | undefined;

beforeAll(async () => {
    // The limiters skip themselves under the test runner; turn that off so the
    // real behaviour is exercised here.
    savedNodeEnv = process.env.NODE_ENV;
    savedVitest = process.env.VITEST;
    process.env.NODE_ENV = 'development';
    delete process.env.VITEST;

    // Imported AFTER the env change, because the limiters read it at call time
    // but the module is evaluated once.
    const { otpSendLimiter, otpVerifyLimiter, funnelRegisterLimiter } =
        await import('@/middleware/rateLimit/otp.rateLimit');

    app = express();
    app.use(express.json());
    // trust proxy off + a fixed test client means every request shares one key.
    app.post('/send', otpSendLimiter, (_req, res) => res.status(200).json({ ok: true }));
    app.post('/verify', otpVerifyLimiter, (_req, res) => res.status(200).json({ ok: true }));
    app.post('/register', funnelRegisterLimiter, (_req, res) => res.status(200).json({ ok: true }));
});

afterAll(() => {
    if (savedNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = savedNodeEnv;
    if (savedVitest !== undefined) process.env.VITEST = savedVitest;
});

describe('otpSendLimiter', () => {
    test('allows a handful of sends to one number, then blocks with 429', async () => {
        const phone = '9876500001';
        const statuses: number[] = [];
        for (let i = 0; i < 7; i++) {
            const res = await request(app).post('/send').send({ phone });
            statuses.push(res.status);
        }
        // A small burst is allowed, then refused. The exact cut-off is config,
        // not behaviour worth pinning in a test.
        expect(statuses[0]).toBe(200);
        expect(statuses.filter((s) => s === 200).length).toBeLessThanOrEqual(6);
        expect(statuses.filter((s) => s === 429).length).toBeGreaterThan(0);
    });

    test('is keyed per number, so one victim cannot be used to lock out another', async () => {
        const a = '9876500002';
        const b = '9876500003';
        for (let i = 0; i < 6; i++) await request(app).post('/send').send({ phone: a });

        // a is now blocked; b must still be able to receive a code.
        expect((await request(app).post('/send').send({ phone: a })).status).toBe(429);
        expect((await request(app).post('/send').send({ phone: b })).status).toBe(200);
    });

    test('normalises the key, so formatting cannot be used to get a fresh budget', async () => {
        const bare = '9876500004';
        for (let i = 0; i < 5; i++) await request(app).post('/send').send({ phone: bare });

        // Same number, different formatting — must hit the same counter.
        expect((await request(app).post('/send').send({ phone: '+91 98765 00004' })).status).toBe(429);
        expect((await request(app).post('/send').send({ phone: '919876500004' })).status).toBe(429);
    });

    test('refuses with a JSON body the client can display', async () => {
        const phone = '9876500005';
        for (let i = 0; i < 5; i++) await request(app).post('/send').send({ phone });
        const res = await request(app).post('/send').send({ phone });

        expect(res.status).toBe(429);
        expect(res.body.message).toMatch(/too many/i);
        // The app's error envelope, so the client renders it like any other error.
        expect(res.body).toHaveProperty('error');
    });
});

describe('otpVerifyLimiter', () => {
    test('caps guesses per source, regardless of which account is targeted', async () => {
        // Keyed on IP rather than phone on purpose: an account-keyed limit would
        // let a guesser reset their budget just by switching target.
        const statuses: number[] = [];
        for (let i = 0; i < 13; i++) {
            const res = await request(app).post('/verify').send({ phone: `98765001${i.toString().padStart(2, '0')}`, otp: '000000' });
            statuses.push(res.status);
        }
        // Property-based rather than exact counts: what matters is that a
        // generous burst is allowed and then limiting kicks in, and that the
        // limit is not keyed on the account being targeted.
        expect(statuses.slice(0, 5).every((s) => s === 200)).toBe(true);
        expect(statuses.filter((s) => s === 429).length).toBeGreaterThan(0);
        expect(statuses.filter((s) => s === 200).length).toBeLessThan(statuses.length);
    });
});

describe('funnelRegisterLimiter', () => {
    test('is looser than the OTP limits but still bounded', async () => {
        // A conversion path behind carrier NAT can legitimately produce several
        // signups from one address, so this is deliberately generous — but it
        // creates accounts, so it cannot be unbounded.
        const statuses: number[] = [];
        for (let i = 0; i < 23; i++) {
            const res = await request(app).post('/register').send({ name: 'A', phone: '9000000000' });
            statuses.push(res.status);
        }
        const allowed = statuses.filter((s) => s === 200).length;
        // Deliberately generous — but bounded, because it creates accounts.
        expect(allowed).toBeGreaterThanOrEqual(15);
        expect(statuses.filter((s) => s === 429).length).toBeGreaterThan(0);
    });
});
