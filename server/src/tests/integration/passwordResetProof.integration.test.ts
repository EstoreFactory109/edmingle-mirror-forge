import { describe, test, expect, beforeAll, afterAll, afterEach, vi } from 'vitest';
import express, { type Express } from 'express';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { MongoMemoryServer } from 'mongodb-memory-server';

/**
 * Password reset must require proof — ISOLATED integration test.
 *
 * `POST /api/common/reset-password` previously accepted `{email, password}` and
 * required no evidence of anything: knowing an address was enough to take over
 * the account. It now demands a single-use token that only the OTP-verification
 * step can mint.
 *
 * These tests are written from the attacker's side first, because that is the
 * property worth locking down.
 */

vi.mock('@/services/Msg91/sendMsg91Otp.service', async () => {
    const actual = await vi.importActual<typeof import('@/services/Msg91/sendMsg91Otp.service')>(
        '@/services/Msg91/sendMsg91Otp.service',
    );
    return { ...actual, default: vi.fn().mockResolvedValue({ success: true, status: 200, message: 'mocked' }) };
});

let mongo: MongoMemoryServer;
let app: Express;
let Profile: typeof import('@/models/Profile/profile.model').default;

const EMAIL = 'victim@example.com';
const PHONE = '919876543211';
const OLD_PASSWORD = 'original-password';

beforeAll(async () => {
    process.env.JSON_WEB_TOKEN_SECRET = process.env.JSON_WEB_TOKEN_SECRET || 'test-jwt-secret';
    mongo = await MongoMemoryServer.create();
    await mongoose.connect(mongo.getUri());

    const commonRoutes = (await import('@/routes/common/common.routes')).default;
    Profile = (await import('@/models/Profile/profile.model')).default;

    app = express();
    app.use(cookieParser() as any);
    app.use(express.json());
    app.use('/api/common', commonRoutes);
});

afterAll(async () => {
    await mongoose.disconnect();
    await mongo.stop();
});

afterEach(async () => {
    await Profile.deleteMany({});
});

const makeVictim = async () =>
    Profile.create({
        first_name: 'Victim', last_name: 'User', email: EMAIL, phone: PHONE,
        role: 'student', password: await bcrypt.hash(OLD_PASSWORD, 10), verified: true,
    });

const passwordUnchanged = async () => {
    const profile = await Profile.findOne({ email: EMAIL }).select('password');
    return bcrypt.compare(OLD_PASSWORD, profile!.password as string);
};

describe('reset-password without proof', () => {
    test('an attacker who knows only the email CANNOT reset the password', async () => {
        await makeVictim();

        const res = await request(app)
            .post('/api/common/reset-password')
            .send({ email: EMAIL, password: 'attacker-password' });

        expect(res.status).toBe(400);
        expect(await passwordUnchanged()).toBe(true);
    });

    test('a fabricated reset token is rejected', async () => {
        await makeVictim();

        const res = await request(app)
            .post('/api/common/reset-password')
            .send({ email: EMAIL, password: 'attacker-password', resetToken: 'f'.repeat(64) });

        expect(res.status).toBe(400);
        expect(await passwordUnchanged()).toBe(true);
    });

    test('a token minted for one account cannot reset another', async () => {
        await makeVictim();
        const other = await Profile.create({
            first_name: 'Other', last_name: 'User', email: 'other@example.com', phone: '919000000011',
            role: 'student', password: await bcrypt.hash('other-password', 10), verified: true,
        });

        // Legitimately obtain a token for `other`.
        await request(app).post('/api/common/forgot-password').send({ email: other.email, phone: other.phone });
        const withOtp = await Profile.findById(other._id).select('otp');
        const verify = await request(app)
            .post('/api/common/verify-forgot-password-otp')
            .send({ email: other.email, otp: withOtp!.otp });
        const stolenToken = verify.body.data.resetToken;
        expect(stolenToken).toEqual(expect.any(String));

        // Try to use it against the victim.
        const res = await request(app)
            .post('/api/common/reset-password')
            .send({ email: EMAIL, password: 'attacker-password', resetToken: stolenToken });

        expect(res.status).toBe(400);
        expect(await passwordUnchanged()).toBe(true);
    });
});

describe('reset-password with proof', () => {
    const obtainToken = async () => {
        await request(app).post('/api/common/forgot-password').send({ email: EMAIL, phone: PHONE });
        const profile = await Profile.findOne({ email: EMAIL }).select('otp');
        const verify = await request(app)
            .post('/api/common/verify-forgot-password-otp')
            .send({ email: EMAIL, otp: profile!.otp });
        expect(verify.status).toBe(200);
        return verify.body.data.resetToken as string;
    };

    test('the genuine flow still works end to end', async () => {
        await makeVictim();
        const token = await obtainToken();

        const res = await request(app)
            .post('/api/common/reset-password')
            .send({ email: EMAIL, password: 'brand-new-password', resetToken: token });

        expect(res.status).toBe(200);
        const profile = await Profile.findOne({ email: EMAIL }).select('password');
        expect(await bcrypt.compare('brand-new-password', profile!.password as string)).toBe(true);
    });

    test('the token is stored hashed, not in the clear', async () => {
        await makeVictim();
        const token = await obtainToken();

        const profile = await Profile.findOne({ email: EMAIL }).select('reset_token_hash');
        expect(profile!.reset_token_hash).toBeTruthy();
        // A database leak must not yield usable reset tokens.
        expect(profile!.reset_token_hash).not.toBe(token);
    });

    test('the token is single-use', async () => {
        await makeVictim();
        const token = await obtainToken();

        const first = await request(app)
            .post('/api/common/reset-password')
            .send({ email: EMAIL, password: 'first-new-password', resetToken: token });
        expect(first.status).toBe(200);

        // Replaying it must not work — otherwise one intercepted token is a
        // standing invitation.
        const replay = await request(app)
            .post('/api/common/reset-password')
            .send({ email: EMAIL, password: 'attacker-password', resetToken: token });
        expect(replay.status).toBe(400);

        const profile = await Profile.findOne({ email: EMAIL }).select('password reset_token_hash');
        expect(await bcrypt.compare('first-new-password', profile!.password as string)).toBe(true);
        expect(profile!.reset_token_hash).toBeFalsy();
    });

    test('an expired token is rejected', async () => {
        await makeVictim();
        const token = await obtainToken();

        // Wind the expiry into the past rather than waiting 15 minutes.
        await Profile.updateOne({ email: EMAIL }, { $set: { reset_token_expiry: new Date(Date.now() - 1000) } });

        const res = await request(app)
            .post('/api/common/reset-password')
            .send({ email: EMAIL, password: 'attacker-password', resetToken: token });

        expect(res.status).toBe(400);
        expect(await passwordUnchanged()).toBe(true);
    });

    test('a short password is still refused even with a valid token', async () => {
        await makeVictim();
        const token = await obtainToken();

        const res = await request(app)
            .post('/api/common/reset-password')
            .send({ email: EMAIL, password: 'short', resetToken: token });

        expect(res.status).toBe(400);
        expect(await passwordUnchanged()).toBe(true);
    });
});
