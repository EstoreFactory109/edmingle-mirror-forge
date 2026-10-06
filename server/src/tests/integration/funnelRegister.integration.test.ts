import { describe, test, expect, beforeAll, afterAll, afterEach, vi } from 'vitest';
import express, { type Express } from 'express';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';

/**
 * Passwordless funnel registration — ISOLATED integration test.
 *
 * Runs the real route chain in-process against an ephemeral in-memory MongoDB.
 * The WhatsApp sender is mocked, so OTPs are generated and persisted exactly as
 * in production but never actually sent; the tests read them from the database.
 *
 * The behaviour that matters most here is the account-takeover policy:
 *
 *   new phone      -> account created AND a session issued (frictionless)
 *   known phone    -> NO session, existingAccount instead (log in to the app)
 *
 * If that second case ever regresses, typing a stranger's phone number into a
 * public web form would hand over their account. It is asserted from several
 * angles below on purpose.
 */

vi.mock('@/services/Msg91/sendMsg91Otp.service', async () => {
    const actual = await vi.importActual<typeof import('@/services/Msg91/sendMsg91Otp.service')>(
        '@/services/Msg91/sendMsg91Otp.service',
    );
    return {
        ...actual,
        // Only the delivery call is stubbed; normalizeMobile stays real because
        // the code under test relies on its exact behaviour.
        default: vi.fn().mockResolvedValue({ success: true, status: 200, message: 'mocked' }),
    };
});

let mongo: MongoMemoryServer;
let app: Express;
let Profile: typeof import('@/models/Profile/profile.model').default;
let FunnelLead: typeof import('@/models/Funnel/funnelLead.model').default;

const PHONE = '9876543210';
const NORMALISED = '919876543210';

beforeAll(async () => {
    process.env.JSON_WEB_TOKEN_SECRET = process.env.JSON_WEB_TOKEN_SECRET || 'test-jwt-secret';
    mongo = await MongoMemoryServer.create();
    await mongoose.connect(mongo.getUri());

    const studentRoutes = (await import('@/routes/student/student.routes')).default;
    Profile = (await import('@/models/Profile/profile.model')).default;
    FunnelLead = (await import('@/models/Funnel/funnelLead.model')).default;

    app = express();
    app.use(cookieParser() as any);
    app.use(express.json());
    app.use('/api/student', studentRoutes);
});

afterAll(async () => {
    await mongoose.disconnect();
    await mongo.stop();
});

afterEach(async () => {
    await Profile.deleteMany({});
    await FunnelLead.deleteMany({});
});

const registerBody = (over: Record<string, unknown> = {}) => ({
    name: 'Ananya',
    phone: PHONE,
    funnel_slug: 'pregnancy-101',
    answers: {
        week: 24,
        first: 'First baby',
        concern: 'Back or hip pain',
        restrict: 'Yes, some restrictions',
        partner: 'Yes',
        profession: 'Homemaker',
    },
    ...over,
});

const register = (over: Record<string, unknown> = {}) =>
    request(app).post('/api/student/funnel-register').send(registerBody(over));

describe('POST /api/student/funnel-register — new phone', () => {
    test('creates a passwordless student and logs them straight in', async () => {
        const res = await register();

        expect(res.status).toBe(201);
        expect(res.body.data.isNewUser).toBe(true);
        expect(res.body.data.requiresOtp).toBe(false);
        expect(res.body.data.accessToken).toEqual(expect.any(String));
        expect(res.body.data.role).toBe('student');

        // The cookie must outlive the browser session, matching every other flow.
        const cookie = (res.headers['set-cookie'] as unknown as string[]).join(';');
        expect(cookie).toContain('accessToken');
        expect(cookie.toLowerCase()).toContain('max-age');

        const profile = await Profile.findOne({ phone: NORMALISED });
        expect(profile).toBeTruthy();
        expect(profile!.signup_source).toBe('funnel');
        expect(profile!.password).toBeUndefined();
        expect(profile!.last_name).toBeUndefined();
        expect(profile!.role).toBe('student');
    });

    test('stores the phone in one canonical format', async () => {
        await register({ phone: '+91 98765 43210' });
        expect(await Profile.countDocuments({ phone: NORMALISED })).toBe(1);
    });

    test('is NOT marked verified, so it does not trigger class auto-enrolment', async () => {
        // The Profile model auto-enrols every VERIFIED student into all "all
        // students" permanent classes. A phone typed into a public form is not a
        // proven phone, so anonymous leads must not land on real class rosters.
        const res = await register();
        expect(res.status).toBe(201);
        const profile = await Profile.findOne({ phone: NORMALISED });
        expect(profile!.verified).toBe(false);
    });

    test('derives the pregnancy fields from the week slider', async () => {
        await register();
        const profile = await Profile.findOne({ phone: NORMALISED });
        expect(profile!.pregnancy_stage).toBe('Pregnant');
        expect(profile!.current_pregnancy_week).toBe(24);
        expect(profile!.trimester).toBe('2nd');
        expect(profile!.due_date).toBeTruthy();
        expect(profile!.work_profession).toBe('Homemaker');
        // The restriction answer seeds medical_conditions with sourced wording.
        expect(profile!.medical_conditions).toContain('from intake quiz');
    });

    test('gets a synthetic, non-deliverable, non-guessable email', async () => {
        await register();
        const profile = await Profile.findOne({ phone: NORMALISED });
        expect(profile!.email).toMatch(/^919876543210\.[0-9a-f]{8}@funnel\..*\.invalid$/);
    });

    test('records the submission as a lead', async () => {
        const res = await register();
        const leads = await FunnelLead.find({});
        expect(leads).toHaveLength(1);
        expect(leads[0].is_new_account).toBe(true);
        expect(leads[0].funnel_slug).toBe('pregnancy-101');
        expect(leads[0].week).toBe(24);
        expect(leads[0].exercise_restricted).toBe('yes');
        expect(leads[0].partner_joining).toBe('yes');
        expect(leads[0].first_baby).toBe(true);
        expect(String(leads[0].profile_id)).toBe(res.body.data.userId);
    });
});

describe('answer keys match the funnel\'s question ids', () => {
    test('the restriction answer seeds medical_conditions under its question id', async () => {
        // Regression: the server read `restrict` while the template sends the
        // question id `restriction`, so a visitor who said her doctor HAD
        // restricted exercise silently got no medical_conditions seeded — a
        // clinically relevant miss that nothing else would have caught.
        const res = await request(app).post('/api/student/funnel-register').send({
            name: 'Ananya',
            phone: '9876511111',
            answers: { week: 30, first_baby: 'second_plus', concern: 'sleep', restriction: 'some', partner: 'no', profession: 'Homemaker' },
        });
        expect(res.status).toBe(201);

        const profile = await Profile.findOne({ phone: '919876511111' });
        expect(profile!.medical_conditions).toContain('Doctor has restricted exercise');
        expect(profile!.work_profession).toBe('Homemaker');
        expect(profile!.trimester).toBe('3rd');

        const lead = await FunnelLead.findOne({ profile_id: profile!._id });
        expect(lead!.exercise_restricted).toBe('yes');
        expect(lead!.first_baby).toBe(false);
        expect(lead!.partner_joining).toBe('no');
        expect(lead!.main_concern).toBe('sleep');
        expect(lead!.week).toBe(30);
    });

    test('the legacy label spellings still work', async () => {
        // The ids are admin-editable data, so both the id and the older label
        // form are accepted.
        const res = await request(app).post('/api/student/funnel-register').send({
            name: 'Meera',
            phone: '9876522222',
            answers: { week: 10, restrict: 'Not sure', partner: 'Maybe', first: 'First baby' },
        });
        expect(res.status).toBe(201);

        const profile = await Profile.findOne({ phone: '919876522222' });
        expect(profile!.medical_conditions).toContain('Unsure');
        expect(profile!.trimester).toBe('1st');

        const lead = await FunnelLead.findOne({ profile_id: profile!._id });
        expect(lead!.exercise_restricted).toBe('unsure');
        expect(lead!.partner_joining).toBe('maybe');
        expect(lead!.first_baby).toBe(true);
    });
});

describe('POST /api/student/funnel-register — known phone (takeover guard)', () => {
    test('NEVER issues a session for a number that already has an account', async () => {
        const first = await register();
        expect(first.status).toBe(201);

        // Someone else types the same number — perhaps a stranger's.
        const second = await register({ name: 'Attacker' });

        expect(second.status).toBe(200);
        expect(second.body.data.existingAccount).toBe(true);
        expect(second.body.data.isNewUser).toBe(false);
        // The ways a session or account detail could leak, all absent.
        expect(second.body.data.accessToken).toBeUndefined();
        expect(second.headers['set-cookie']).toBeUndefined();
        expect(second.body.data.password).toBeUndefined();
        expect(second.body.data.phone).toBeUndefined();
    });

    test('tells her to log in and buy in the app, with the funnel\'s course', async () => {
        const courseId = new mongoose.Types.ObjectId();
        await mongoose.connection.db!.collection('funnels').insertOne({ slug: 'pregnancy-101', course_id: courseId });
        await register();

        const res = await register();

        expect(res.body.data.existingAccount).toBe(true);
        expect(res.body.data.alreadyEnrolled).toBe(false);
        expect(res.body.data.courseId).toBe(String(courseId));
        expect(res.body.message).toMatch(/log in/i);
        await mongoose.connection.db!.collection('funnels').deleteMany({});
    });

    test('says she already has the program when the account is enrolled in it', async () => {
        const courseId = new mongoose.Types.ObjectId();
        await mongoose.connection.db!.collection('funnels').insertOne({ slug: 'pregnancy-101', course_id: courseId });
        await register();
        const profile = await Profile.findOne({ phone: NORMALISED });
        await mongoose.connection.db!.collection('enrollments').insertOne({
            student_id: profile!._id, course_id: courseId, status: 'active', expire_date: new Date(Date.now() + 86400e3)
        });

        const res = await register();

        expect(res.body.data.existingAccount).toBe(true);
        expect(res.body.data.alreadyEnrolled).toBe(true);
        await mongoose.connection.db!.collection('funnels').deleteMany({});
        await mongoose.connection.db!.collection('enrollments').deleteMany({});
    });

    test('the same visit re-submitting (already logged in as the account it just created) continues', async () => {
        const first = await register();
        const token = first.body.data.accessToken as string;

        const again = await register().set('Authorization', `Bearer ${token}`);

        expect(again.status).toBe(200);
        expect(again.body.data.existingAccount).toBeUndefined();
        expect(again.body.data.accessToken).toEqual(expect.any(String));
        expect(await Profile.countDocuments({})).toBe(1);
    });

    test('an older funnel account, even while logged in, is sent to log in to the app', async () => {
        const first = await register();
        const token = first.body.data.accessToken as string;
        await Profile.collection.updateOne({ phone: NORMALISED }, { $set: { createdAt: new Date(Date.now() - 2 * 86400e3) } });

        const again = await register().set('Authorization', `Bearer ${token}`);

        expect(again.body.data.existingAccount).toBe(true);
        expect(again.body.data.accessToken).toBeUndefined();
    });

    test('someone logged in as a DIFFERENT account is still sent to log in', async () => {
        const mine = await register({ phone: '919812345678' });
        await register();

        const res = await register().set('Authorization', `Bearer ${mine.body.data.accessToken}`);

        expect(res.body.data.existingAccount).toBe(true);
        expect(res.body.data.accessToken).toBeUndefined();
    });

    test('recognises an old account whose number was saved with spaces', async () => {
        await Profile.collection.insertOne({ first_name: 'Old', email: 'old@example.com', phone: '+91 98765 43213', role: 'student' } as any);

        const res = await register({ phone: '919876543213', country_code: '91' });

        expect(res.body.data.existingAccount).toBe(true);
        expect(await Profile.countDocuments({})).toBe(1);
    });

    test('a +1 visitor whose 10 digits match a VERIFIED Indian code-less number is someone else -> new account', async () => {
        await Profile.collection.insertOne({ first_name: 'Old', email: 'in@example.com', phone: '9876543210', role: 'student', verified: true } as any);

        const res = await register({ phone: '19876543210', country_code: '1' });

        expect(res.status).toBe(201);
        expect(await Profile.countDocuments({})).toBe(2);
    });

    test('a +1 visitor whose 10 digits match an UNVERIFIED code-less number is sent to log in', async () => {
        await Profile.collection.insertOne({ first_name: 'Old', email: 'in@example.com', phone: '9876543210', role: 'student', verified: false } as any);

        const res = await register({ phone: '19876543210', country_code: '1' });

        expect(res.body.data.existingAccount).toBe(true);
    });

    test('does not create a second account, and does not rename the first', async () => {
        await register();
        await register({ name: 'Attacker' });

        expect(await Profile.countDocuments({})).toBe(1);
        const profile = await Profile.findOne({ phone: NORMALISED });
        expect(profile!.first_name).toBe('Ananya');
    });

    test('still records the answers, so nothing typed is lost', async () => {
        await register();
        await register({ name: 'Ananya' });

        const leads = await FunnelLead.find({}).sort({ createdAt: 1 });
        expect(leads).toHaveLength(2);
        expect(leads[1].is_new_account).toBe(false);
    });

    test('the returning visitor can then log in with an OTP', async () => {
        await register();

        const sent = await request(app).post('/api/student/login-otp').send({ phone: PHONE });
        expect(sent.status).toBe(200);
        // The phone comes back (the client needs it to call verify), but the OTP
        // itself must not. Read the real code from the database instead.
        expect(sent.body.data.otp).toBeUndefined();

        const profile = await Profile.findOne({ phone: NORMALISED }).select('otp otp_purpose');
        expect(profile!.otp_purpose).toBe('login');

        const verified = await request(app)
            .post('/api/student/verify-login-otp')
            .send({ phone: PHONE, otp: profile!.otp });

        expect(verified.status).toBe(200);
        expect(verified.body.data.accessToken).toEqual(expect.any(String));
        // Passing the OTP is what proves the phone.
        const after = await Profile.findOne({ phone: NORMALISED });
        expect(after!.verified).toBe(true);
    });
});

describe('POST /api/student/funnel-register — validation', () => {
    test('rejects a name that is too short and a malformed number', async () => {
        expect((await register({ name: 'A' })).status).toBe(400);
        expect((await register({ phone: '12345' })).status).toBe(400);
        // Indian mobiles start 6-9; a leading 5 is not a real number.
        expect((await register({ phone: '5876543210' })).status).toBe(400);
    });

    test('a registration with no answers still succeeds', async () => {
        // The quiz is optional data; failing the signup over it would lose a sale.
        const res = await register({ answers: {} });
        expect(res.status).toBe(201);
    });
});

/**
 * The funnel's country-code dropdown: the client concatenates country_code +
 * national digits into `phone` and sends `country_code` alongside so the
 * server can validate the digit count for THAT country, not assume India.
 */
describe('POST /api/student/funnel-register — country codes', () => {
    test('accepts a non-Indian number of the right length and stores it exactly as sent', async () => {
        // UAE: dial code 971, 9-digit mobile.
        const res = await register({ phone: '971501234567', country_code: '971' });
        expect(res.status).toBe(201);

        const stored = await Profile.findOne({ email: { $regex: '^971501234567' } });
        expect(stored?.phone).toBe('971501234567');
    });

    test('rejects a non-Indian number with the wrong digit count for its country', async () => {
        // UAE needs 9 digits; this has 8 — the digit-count rule the dropdown promises.
        const res = await register({ phone: '97150123456', country_code: '971' });
        expect(res.status).toBe(400);
    });

    /**
     * Regression: Singapore's dial code (65, 2 digits) plus its 8-digit mobile
     * concatenates to exactly 10 digits — the same total length normalizeMobile
     * uses to decide "this is a bare Indian number, prepend 91". Storing a
     * Singapore number through that path would silently corrupt it into a
     * 12-digit non-number. country_code being present must bypass the guess
     * entirely.
     */
    test('a Singapore number does not get mistaken for a bare Indian one', async () => {
        const res = await register({ phone: '6587654321', country_code: '65' });
        expect(res.status).toBe(201);

        const stored = await Profile.findOne({ email: { $regex: '^6587654321' } });
        expect(stored?.phone).toBe('6587654321');
        expect(stored?.phone).not.toMatch(/^91/);
    });

    test('an unrecognised country_code is refused, not silently accepted', async () => {
        // Not in the dropdown's list — a tampered request, not a real country.
        const res = await register({ phone: '999123456789', country_code: '999' });
        expect(res.status).toBe(400);
    });

    test('omitting country_code still works exactly as before (older client, or a direct API call)', async () => {
        const res = await register({ phone: PHONE, country_code: undefined });
        expect(res.status).toBe(201);
        const stored = await Profile.findOne({ email: { $regex: `^${NORMALISED}` } });
        expect(stored?.phone).toBe(NORMALISED);
    });
});

describe('OTP hardening', () => {
    test('locks the account after repeated wrong codes, and clears the code', async () => {
        await register();
        await request(app).post('/api/student/login-otp').send({ phone: PHONE });

        // Budget is 5 by default.
        for (let i = 0; i < 4; i++) {
            const bad = await request(app).post('/api/student/verify-login-otp').send({ phone: PHONE, otp: '000000' });
            expect(bad.status).toBe(400);
        }
        const locked = await request(app).post('/api/student/verify-login-otp').send({ phone: PHONE, otp: '000000' });
        expect(locked.status).toBe(429);

        const profile = await Profile.findOne({ phone: NORMALISED }).select('otp otp_locked_until otp_attempts');
        expect(profile!.otp_locked_until).toBeTruthy();
        // The live code is destroyed on lockout, so waiting out the window does
        // not resume guessing against the same code.
        expect(profile!.otp).toBeFalsy();
    });

    test('a correct code is refused while the account is locked', async () => {
        await register();
        await request(app).post('/api/student/login-otp').send({ phone: PHONE });
        const profile = await Profile.findOne({ phone: NORMALISED }).select('otp');
        const realOtp = profile!.otp as string;

        for (let i = 0; i < 5; i++) {
            await request(app).post('/api/student/verify-login-otp').send({ phone: PHONE, otp: '000000' });
        }

        const res = await request(app).post('/api/student/verify-login-otp').send({ phone: PHONE, otp: realOtp });
        expect(res.status).toBe(429);
    });

    test('requesting a new code resets the guess budget', async () => {
        await register();
        await request(app).post('/api/student/login-otp').send({ phone: PHONE });
        for (let i = 0; i < 3; i++) {
            await request(app).post('/api/student/verify-login-otp').send({ phone: PHONE, otp: '000000' });
        }
        await request(app).post('/api/student/login-otp').send({ phone: PHONE });

        const profile = await Profile.findOne({ phone: NORMALISED }).select('otp otp_attempts');
        expect(profile!.otp_attempts).toBe(0);

        const res = await request(app)
            .post('/api/student/verify-login-otp')
            .send({ phone: PHONE, otp: profile!.otp });
        expect(res.status).toBe(200);
    });

    test('resend-otp does not return the OTP in its response body', async () => {
        // This endpoint used to echo the generated code, which was a complete
        // authentication bypass for anyone who knew an email and phone number.
        await register();
        const profile = await Profile.findOne({ phone: NORMALISED });

        const res = await request(app)
            .post('/api/student/resend-otp')
            .send({ email: profile!.email, phone: NORMALISED });

        expect(res.status).toBe(200);
        expect(res.body.data).toBeNull();
    });
});

describe('POST /api/student/funnel-profile', () => {
    const authed = async () => {
        const res = await register();
        return res.body.data.accessToken as string;
    };

    test('requires authentication', async () => {
        await register();
        const res = await request(app).post('/api/student/funnel-profile').send({ address: 'x', city: 'y' });
        expect(res.status).toBe(401);
    });

    test('saves the courier address without touching the derived pregnancy data', async () => {
        const token = await authed();

        const res = await request(app)
            .post('/api/student/funnel-profile')
            .set('Authorization', `Bearer ${token}`)
            .send({ address: 'Flat 4, Green Road', city: 'Ahmedabad', pincode: '380015' });

        expect(res.status).toBe(200);

        const profile = await Profile.findOne({ phone: NORMALISED });
        expect(profile!.address).toBe('Flat 4, Green Road, Ahmedabad');
        expect(profile!.pincode).toBe('380015');
        // The regression this endpoint exists to avoid: mandatory-info/update
        // would have blanked these.
        expect(profile!.pregnancy_stage).toBe('Pregnant');
        expect(profile!.trimester).toBe('2nd');
        expect(profile!.current_pregnancy_week).toBe(24);
        // And it must not silently mark the phone proven.
        expect(profile!.verified).toBe(false);
    });

    test('replacing the placeholder email re-mints the token', async () => {
        // Nearly every repository looks users up by EMAIL, and so does the JWT,
        // so changing it would silently invalidate the caller's token.
        const token = await authed();

        const res = await request(app)
            .post('/api/student/funnel-profile')
            .set('Authorization', `Bearer ${token}`)
            .send({ address: 'Flat 4', city: 'Ahmedabad', email: 'ananya@example.com' });

        expect(res.status).toBe(200);
        expect(res.body.data.accessToken).toEqual(expect.any(String));
        expect(res.body.data.accessToken).not.toBe(token);

        const profile = await Profile.findOne({ phone: NORMALISED });
        expect(profile!.email).toBe('ananya@example.com');
    });

    test('refuses an email already used by someone else', async () => {
        await Profile.create({
            first_name: 'Other', last_name: 'User', email: 'taken@example.com',
            phone: '919000000009', role: 'student', password: 'x'.repeat(60), verified: true,
        });
        const token = await authed();

        const res = await request(app)
            .post('/api/student/funnel-profile')
            .set('Authorization', `Bearer ${token}`)
            .send({ email: 'taken@example.com' });

        expect(res.status).toBe(409);
    });
});

describe('create-student is unaffected by the relaxed validators', () => {
    test('still rejects a signup with no password or last name', async () => {
        // The funnel's relaxations are gated on signup_source, so the normal
        // path must keep refusing half-built accounts.
        const noPassword = await request(app).post('/api/student/create-student').send({
            first_name: 'Test', last_name: 'User', email: 'a@b.com', phone: '9111111111', role: 'student',
        });
        expect(noPassword.status).toBe(400);

        const noLastName = await request(app).post('/api/student/create-student').send({
            first_name: 'Test', email: 'a@b.com', phone: '9111111111', role: 'student', password: 'password123',
        });
        expect(noLastName.status).toBe(400);
    });
});

/**
 * Post-purchase WhatsApp verification, on the thank-you screen.
 *
 * This is the highest-risk surface added to the funnel: it can MOVE an
 * account to a different phone number, and the number is the login identity.
 * The property that must never regress is that the swap happens only after a
 * code sent to the NEW number comes back — otherwise typing a stranger's
 * number here, then using OTP login, is a complete account takeover.
 */
describe('POST /api/student/funnel-phone-otp + funnel-phone-verify', () => {
    const authed = async () => {
        const res = await register();
        return res.body.data.accessToken as string;
    };
    const readOtp = async () => (await Profile.findOne({ email: { $regex: '@' } }).sort({ createdAt: -1 }))?.otp;

    const sendOtp = (token: string, body: Record<string, unknown>) =>
        request(app).post('/api/student/funnel-phone-otp').set('Authorization', `Bearer ${token}`).send(body);
    const verifyOtp = (token: string, otp: string) =>
        request(app).post('/api/student/funnel-phone-verify').set('Authorization', `Bearer ${token}`).send({ otp });

    test('both endpoints require authentication', async () => {
        await register();
        await request(app).post('/api/student/funnel-phone-otp').send({ phone: NORMALISED, country_code: '91' }).expect(401);
        await request(app).post('/api/student/funnel-phone-verify').send({ otp: '123456' }).expect(401);
    });

    test('verifying the SAME number marks it verified and leaves the number alone', async () => {
        const token = await authed();
        expect((await Profile.findOne({ phone: NORMALISED }))!.verified).toBe(false);

        await sendOtp(token, { phone: NORMALISED, country_code: '91' }).expect(200);
        const otp = await readOtp();
        await verifyOtp(token, otp!).expect(200);

        const profile = await Profile.findOne({ phone: NORMALISED });
        expect(profile!.verified).toBe(true);
        expect(profile!.phone).toBe(NORMALISED);
        expect(profile!.pending_phone ?? null).toBeNull();
    });

    test('a DIFFERENT number is parked, NOT applied, until the code comes back', async () => {
        const token = await authed();
        const NEW = '919812345678';

        await sendOtp(token, { phone: NEW, country_code: '91' }).expect(200);

        // The account still answers to the old number at this point. This is
        // the takeover guard: no code, no swap.
        const midway = await Profile.findOne({ phone: NORMALISED });
        expect(midway).not.toBeNull();
        expect(midway!.pending_phone).toBe(NEW);
        expect(await Profile.findOne({ phone: NEW })).toBeNull();

        await verifyOtp(token, midway!.otp!).expect(200);

        const after = await Profile.findOne({ _id: midway!._id });
        expect(after!.phone).toBe(NEW);
        expect(after!.verified).toBe(true);
        expect(after!.pending_phone ?? null).toBeNull();
    });

    test('refuses a number another account already owns', async () => {
        const token = await authed();
        await Profile.create({
            first_name: 'Someone', last_name: 'Else', email: `other-${Math.random()}@example.com`,
            phone: '919888777666', role: 'student', password: 'hashed-password-placeholder', verified: true,
        });

        const res = await sendOtp(token, { phone: '919888777666', country_code: '91' });
        expect(res.status).toBe(409);
        // And nothing was parked, so a later correct code cannot complete it.
        expect((await Profile.findOne({ phone: NORMALISED }))!.pending_phone ?? null).toBeNull();
    });

    test('a wrong code is refused, and the account locks after the attempt budget', async () => {
        const token = await authed();
        await sendOtp(token, { phone: NORMALISED, country_code: '91' }).expect(200);

        for (let i = 0; i < 4; i++) {
            expect((await verifyOtp(token, '000000')).status).toBe(400);
        }
        expect((await verifyOtp(token, '000000')).status).toBe(429);

        expect((await Profile.findOne({ phone: NORMALISED }))!.verified).toBe(false);
    });

    /** A login code must not be spendable on a number change. */
    test('a code issued for login cannot complete a phone change', async () => {
        const token = await authed();
        await request(app).post('/api/student/login-otp').send({ phone: NORMALISED }).expect(200);
        const loginOtp = (await Profile.findOne({ phone: NORMALISED }))!.otp!;

        const res = await verifyOtp(token, loginOtp);
        expect(res.status).toBe(400);
        expect(res.body.message).toMatch(/different action/i);
    });

    test('rejects a number that fails the funnel\'s own validation', async () => {
        const token = await authed();
        // 9 digits under +91, which requires 10.
        await sendOtp(token, { phone: '91987654321', country_code: '91' }).expect(400);
    });
});
