import { describe, test, expect, beforeAll, afterAll, afterEach, vi } from 'vitest';
import express, { type Express } from 'express';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';

/**
 * Signup flow — ISOLATED integration test.
 *
 * Unlike the Playwright e2e (which talks to a running server and therefore
 * writes to whatever real database that server is connected to), this test runs
 * the Express routes in-process against an ephemeral mongodb-memory-server. It
 * touches NO real database, needs NO network, and leaves nothing behind.
 *
 * The external WhatsApp/MSG91 OTP sender is mocked, so the OTP is generated and
 * persisted to the in-memory DB (exactly as in production) but never actually
 * sent anywhere. We read the OTP straight from the DB to complete verification.
 */

// Mock the external OTP sender BEFORE the route chain is imported. vitest hoists
// vi.mock above the imports, so the real MSG91 module is never loaded.
vi.mock('@/services/Msg91/sendMsg91Otp.service', () => ({
  default: vi.fn().mockResolvedValue({ success: true, status: 200, message: 'mocked' }),
}));

let mongo: MongoMemoryServer;
let app: Express;
// Loaded dynamically in beforeAll (after env + mongoose are ready).
let Profile: typeof import('@/models/Profile/profile.model').default;

beforeAll(async () => {
  // The verify step issues a JWT; the token util reads this at import time, so it
  // MUST be set before the route chain (which pulls in the config) is imported.
  process.env.JSON_WEB_TOKEN_SECRET = process.env.JSON_WEB_TOKEN_SECRET || 'test-jwt-secret';

  // Spin up an isolated in-memory MongoDB and point mongoose at it.
  mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());

  // Import the routes/models only now — after env + the mongoose connection and
  // the vi.mock above are in place. This also avoids triggering the app's own
  // dbConnect() (which would dial the real DB and process.exit on failure).
  const studentRoutes = (await import('@/routes/student/student.routes')).default;
  Profile = (await import('@/models/Profile/profile.model')).default;

  app = express();
  app.use(cookieParser());
  app.use(express.json());
  app.use('/api/student', studentRoutes);
});

afterEach(async () => {
  // Keep each test independent (phone/email are unique-indexed).
  await Profile.deleteMany({});
});

afterAll(async () => {
  await mongoose.disconnect();
  if (mongo) await mongo.stop();
});

describe('Signup (integration, in-memory DB)', () => {
  test('signs up with essentials only (no pregnancy_stage), then verifies the phone', async () => {
    const email = 'isolated_signup@example.com';
    const phone = '9000000001';

    // 1) Sign up with ONLY the fields the new signup form sends — no pregnancy_stage.
    const createRes = await request(app)
      .post('/api/student/create-student')
      .send({
        first_name: 'Iso',
        last_name: 'Lated',
        email,
        phone,
        role: 'student',
        password: 'Test@12345', // >= 8 chars
      });

    expect(createRes.status, createRes.text).toBe(200);

    // The user really landed in the (in-memory) DB, unverified, with an OTP.
    const created = await Profile.findOne({ email }).select('otp verified pregnancy_stage');
    expect(created, 'profile should exist in the in-memory DB').toBeTruthy();
    expect(created?.verified).toBe(false);
    expect(created?.pregnancy_stage == null || created?.pregnancy_stage === '').toBe(true);
    const otp = created?.otp;
    expect(otp, 'an OTP should have been generated + stored').toBeTruthy();

    // 2) Verify the phone with that OTP -> verified + access token issued.
    const verifyRes = await request(app)
      .post('/api/student/verify-phone-number')
      .send({ email, phone, otp });

    expect(verifyRes.status, verifyRes.text).toBe(200);
    expect(verifyRes.body?.data?.accessToken, 'verify should issue an access token').toBeTruthy();

    const after = await Profile.findOne({ email }).select('verified');
    expect(after?.verified).toBe(true);
  });

  test('rejects a password shorter than 8 characters and creates no user', async () => {
    const email = 'isolated_shortpw@example.com';

    const res = await request(app)
      .post('/api/student/create-student')
      .send({
        first_name: 'Short',
        last_name: 'Pass',
        email,
        phone: '9000000002',
        role: 'student',
        password: 'Test@12', // 7 chars — below the minimum
      });

    expect(res.status).toBe(400);
    expect(res.body?.message).toMatch(/8 characters/i);

    const created = await Profile.findOne({ email });
    expect(created, 'no profile should be created for an invalid password').toBeNull();
  });

  const signup = (over: Record<string, unknown>) =>
    request(app).post('/api/student/create-student').send({
      first_name: 'Cc', last_name: 'Test', email: `cc_${Math.random()}@example.com`,
      role: 'student', password: 'Test@12345', ...over,
    });

  test('stores the selected country code in front of the number', async () => {
    const res = await signup({ phone: '9407580742', country_code: '1' });

    expect(res.status, res.text).toBe(200);
    expect((await Profile.findOne({ phone: '19407580742' }))).toBeTruthy();
  });

  test('stores an Indian number as 91 + digits', async () => {
    const res = await signup({ phone: '98765 43210', country_code: '91' });

    expect(res.status, res.text).toBe(200);
    expect((await Profile.findOne({ phone: '919876543210' }))).toBeTruthy();
  });

  test('rejects a number with the wrong length for the selected country', async () => {
    const res = await signup({ phone: '94075807', country_code: '1' });

    expect(res.status).toBe(400);
    expect(res.body?.message).toMatch(/valid WhatsApp number/i);
    expect(await Profile.countDocuments({})).toBe(0);
  });

  const existing = (phone: string, verified = false) =>
    Profile.collection.insertOne({ first_name: 'Old', email: `old_${Math.random()}@example.com`, phone, role: 'student', verified } as any);

  test('step 1: the full number (code + digits) already exists -> 409', async () => {
    await existing('919876543210');
    const res = await signup({ phone: '9876543210', country_code: '91' });

    expect(res.status).toBe(409);
    expect(res.body?.message).toMatch(/already exists/i);
  });

  test('step 2 with +91: an old code-less number is the same number -> 409', async () => {
    await existing('9876543210');
    const res = await signup({ phone: '9876543210', country_code: '91' });

    expect(res.status).toBe(409);
  });

  test('step 2 with another code, old number never verified -> claim: code goes to the NEW number', async () => {
    const { insertedId } = await existing('9407580742');
    const res = await signup({ phone: '9407580742', country_code: '1' });

    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({ claimRequired: true, phone: '19407580742' });
    expect(await Profile.countDocuments({})).toBe(1); // no second account

    const sendOtp = (await import('@/services/Msg91/sendMsg91Otp.service')).default as any;
    expect(sendOtp.mock.calls.at(-1)[0]).toBe('19407580742'); // not 919407580742

    const parked = await Profile.findById(insertedId).select('phone pending_phone otp otp_purpose');
    expect(parked!.phone).toBe('9407580742'); // unchanged until the code comes back
    expect(parked!.pending_phone).toBe('19407580742');

    const verified = await request(app).post('/api/student/verify-login-otp').send({ phone: '+19407580742', otp: parked!.otp });
    expect(verified.status, verified.text).toBe(200);
    expect(verified.body.data.accessToken).toEqual(expect.any(String));

    const after = await Profile.findById(insertedId).select('phone pending_phone verified');
    expect(after!.phone).toBe('19407580742');
    expect(after!.pending_phone ?? null).toBeNull();
    expect(after!.verified).toBe(true);
  });

  test('a wrong code does not change the number', async () => {
    const { insertedId } = await existing('9407580742');
    await signup({ phone: '9407580742', country_code: '1' });

    const res = await request(app).post('/api/student/verify-login-otp').send({ phone: '+19407580742', otp: '000000' });
    expect(res.status).toBe(400);
    expect((await Profile.findById(insertedId))!.phone).toBe('9407580742');
  });

  test('step 2 with another code, old number VERIFIED on +91 -> a different person, signs up', async () => {
    await existing('9407580742', true);
    const res = await signup({ phone: '9407580742', country_code: '1' });

    expect(res.status, res.text).toBe(200);
    expect(res.body.data?.claimRequired).toBeUndefined();
    expect(await Profile.findOne({ phone: '19407580742' })).toBeTruthy();
    expect(await Profile.countDocuments({})).toBe(2);
  });

  test('an old number with a DIFFERENT code is a different number -> signs up', async () => {
    await existing('+919407580742');
    const res = await signup({ phone: '9407580742', country_code: '1' });

    expect(res.status, res.text).toBe(200);
    expect(await Profile.countDocuments({})).toBe(2);
  });

  test('works for any code, not just +1 (UK)', async () => {
    await existing('7440012246');
    const res = await signup({ phone: '7440012246', country_code: '44' });

    expect(res.body.data).toEqual({ claimRequired: true, phone: '447440012246' });
  });

  test('OTP login with a +code number never falls back to the +91 version of a verified number', async () => {
    await existing('9407580742', true);
    const res = await request(app).post('/api/student/login-otp').send({ phone: '+19407580742' });

    expect(res.status).toBe(404);
  });

  test('OTP login with +91 finds an old code-less number, and the full login works', async () => {
    const { insertedId } = await existing('9876543210', true);
    const sent = await request(app).post('/api/student/login-otp').send({ phone: '+919876543210' });
    expect(sent.status, sent.text).toBe(200);

    const { otp } = (await Profile.findById(insertedId).select('otp'))!;
    const res = await request(app).post('/api/student/verify-login-otp').send({ phone: '+919876543210', otp });
    expect(res.status, res.text).toBe(200);
    expect(res.body.data.accessToken).toEqual(expect.any(String));
  });

  test('OTP login with +91 does not reach a +1 account that shares the 10 digits', async () => {
    await existing('+19876543210', true);
    const res = await request(app).post('/api/student/login-otp').send({ phone: '+919876543210' });

    expect(res.status).toBe(404);
  });

  test('OTP login with a +code number starts the same claim', async () => {
    const { insertedId } = await existing('9407580742');
    const res = await request(app).post('/api/student/login-otp').send({ phone: '+19407580742' });

    expect(res.status).toBe(200);
    expect((await Profile.findById(insertedId))!.pending_phone).toBe('19407580742');
  });

  test('finds an old number saved with spaces and brackets', async () => {
    await existing('+1 (250) 204-0599');
    const res = await signup({ phone: '2502040599', country_code: '1' });

    expect(res.status).toBe(409);
  });

  test('no match in either step -> signs up', async () => {
    await existing('919876543210');
    const res = await signup({ phone: '9876543299', country_code: '91' });

    expect(res.status, res.text).toBe(200);
  });

  test('rejects an unknown country code', async () => {
    const res = await signup({ phone: '9407580742', country_code: '999' });

    expect(res.status).toBe(400);
  });

  test('rejects signup when a required field is missing', async () => {
    const res = await request(app)
      .post('/api/student/create-student')
      .send({
        first_name: 'No',
        last_name: 'Email',
        phone: '9000000003',
        role: 'student',
        password: 'Test@12345',
      });

    expect(res.status).toBe(400);
    expect(res.body?.message).toMatch(/required/i);
  });
});
