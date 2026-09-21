import { describe, test, expect, beforeAll, beforeEach, vi } from 'vitest';
import express, { type Express } from 'express';
import request from 'supertest';

/**
 * Who is allowed to make us send a WhatsApp.
 *
 * /api/gmail/push is reachable by anyone on the internet and its effect is
 * "message a phone number". The signed-token check is therefore the entire
 * security story for this route, and these tests exist because a mistake here
 * would not look like a bug — it would look like the feature working, while
 * being a messaging oracle for whoever found the URL.
 *
 * Every rejection path is asserted separately, because each is a different way
 * in: no token at all, a token Google did not sign, a token for a different
 * audience, and a validly-signed token belonging to some other principal.
 */

let app: Express;
const verifyIdToken = vi.hoisted(() => vi.fn());
const processMailbox = vi.hoisted(() => vi.fn());

vi.mock('google-auth-library', () => ({
    OAuth2Client: class { verifyIdToken = verifyIdToken; }
}));
vi.mock('@/services/Gmail/gmailLeadProcessor', () => ({
    processMailbox,
    loadFunnelCandidates: vi.fn(),
    funnelUrlFor: vi.fn()
}));

const SERVICE_ACCOUNT = 'gmail-push@p101.iam.gserviceaccount.com';
const AUDIENCE = 'https://app.pregnancy101.in/api/gmail/push';

/** A Pub/Sub push body naming a mailbox. */
const pushBody = (emailAddress = 'ankan12000220057@gmail.com') => ({
    message: {
        data: Buffer.from(JSON.stringify({ emailAddress, historyId: '1234' })).toString('base64')
    }
});

const goodTicket = () => ({
    getPayload: () => ({ email: SERVICE_ACCOUNT, email_verified: true, aud: AUDIENCE })
});

beforeAll(async () => {
    process.env.GMAIL_PUSH_SERVICE_ACCOUNT = SERVICE_ACCOUNT;
    process.env.GMAIL_PUSH_AUDIENCE = AUDIENCE;

    const gmailRoutes = (await import('@/routes/gmail/gmail.routes')).default;
    app = express();
    app.use(express.json());
    app.use('/api/gmail', gmailRoutes);
});

beforeEach(() => {
    verifyIdToken.mockReset();
    processMailbox.mockReset();
    processMailbox.mockResolvedValue({ processed: 1, sent: 1, skipped: 0 });
});

describe('rejects anyone who is not Google', () => {
    test('no Authorization header at all', async () => {
        const res = await request(app).post('/api/gmail/push').send(pushBody());

        expect(res.status).toBe(401);
        expect(processMailbox).not.toHaveBeenCalled();
    });

    test('a token Google did not sign', async () => {
        // The critical one. A token can be fabricated by anyone; only
        // verification against Google's keys distinguishes a real push.
        verifyIdToken.mockRejectedValue(new Error('Invalid token signature'));

        const res = await request(app)
            .post('/api/gmail/push')
            .set('Authorization', 'Bearer forged.jwt.here')
            .send(pushBody());

        expect(res.status).toBe(401);
        expect(processMailbox).not.toHaveBeenCalled();
    });

    test('a validly-signed token for a DIFFERENT principal', async () => {
        // Correctly signed by Google, but issued to someone else's service
        // account — e.g. any other GCP project pointed at our URL.
        verifyIdToken.mockResolvedValue({
            getPayload: () => ({ email: 'someone-else@other-project.iam.gserviceaccount.com', email_verified: true })
        });

        const res = await request(app)
            .post('/api/gmail/push')
            .set('Authorization', 'Bearer real.but.wrong')
            .send(pushBody());

        expect(res.status).toBe(403);
        expect(processMailbox).not.toHaveBeenCalled();
    });

    test('a token whose email is not verified', async () => {
        verifyIdToken.mockResolvedValue({
            getPayload: () => ({ email: SERVICE_ACCOUNT, email_verified: false })
        });

        const res = await request(app)
            .post('/api/gmail/push')
            .set('Authorization', 'Bearer unverified')
            .send(pushBody());

        expect(res.status).toBe(403);
        expect(processMailbox).not.toHaveBeenCalled();
    });

    test('the audience is actually checked, not just accepted', async () => {
        verifyIdToken.mockResolvedValue(goodTicket());

        await request(app).post('/api/gmail/push').set('Authorization', 'Bearer t').send(pushBody());

        // Passing the audience to the verifier is what makes a token minted for
        // a different service unusable here.
        expect(verifyIdToken).toHaveBeenCalledWith(expect.objectContaining({ audience: AUDIENCE }));
    });
});

describe('accepts a genuine push', () => {
    test('processes the named mailbox', async () => {
        verifyIdToken.mockResolvedValue(goodTicket());

        const res = await request(app)
            .post('/api/gmail/push')
            .set('Authorization', 'Bearer good')
            .send(pushBody('ankan12000220057@gmail.com'));

        expect(res.status).toBe(204);
        expect(processMailbox).toHaveBeenCalledWith('ankan12000220057@gmail.com');
    });

    test('ACKs even when processing throws, so Pub/Sub does not storm us', async () => {
        // The work is idempotent and every failure is recorded on the lead row,
        // so redelivery buys nothing and a retry storm costs real money.
        verifyIdToken.mockResolvedValue(goodTicket());
        processMailbox.mockRejectedValue(new Error('mongo down'));

        const res = await request(app)
            .post('/api/gmail/push')
            .set('Authorization', 'Bearer good')
            .send(pushBody());

        expect(res.status).toBe(204);
    });

    test('ACKs an empty or unreadable payload rather than looping on it', async () => {
        verifyIdToken.mockResolvedValue(goodTicket());

        const res = await request(app)
            .post('/api/gmail/push')
            .set('Authorization', 'Bearer good')
            .send({ message: { data: 'not-valid-base64-json' } });

        expect(res.status).toBe(204);
        expect(processMailbox).not.toHaveBeenCalled();
    });
});

describe('refuses to run unconfigured', () => {
    test('503 when the expected principal is not set', async () => {
        // Fail closed. An unset service account must not degrade into
        // "accept anything" — that would be an open messaging endpoint.
        //
        // The config is read inside the handler, so the value is flipped on the
        // live object rather than by resetting modules — re-importing would
        // re-register the mongoose models and throw OverwriteModelError.
        const { env } = await import('@/config/configurations');
        const saved = env.gmailPushServiceAccount;
        (env as any).gmailPushServiceAccount = undefined;

        try {
            const res = await request(app)
                .post('/api/gmail/push')
                .set('Authorization', 'Bearer anything')
                .send(pushBody());

            expect(res.status).toBe(503);
            expect(processMailbox).not.toHaveBeenCalled();
        } finally {
            (env as any).gmailPushServiceAccount = saved;
        }
    });
});
