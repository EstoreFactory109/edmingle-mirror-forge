import { describe, test, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';

/**
 * The inbound-lead processor, against a real Mongo with only Gmail and MSG91
 * stubbed.
 *
 * Two behaviours justify this file on their own:
 *
 *   1. IDEMPOTENCY. Pub/Sub guarantees at-least-once delivery and Gmail's
 *      history windows overlap, so the same message id WILL arrive more than
 *      once. Without the claim-before-work lock that means one form submission
 *      becomes two or three WhatsApps to a stranger.
 *   2. THE SENDER FILTER. This is the only thing standing between "an email
 *      arrived" and "we messaged a phone number", so every skip path is
 *      asserted, including that it is RECORDED — a silent skip is
 *      indistinguishable from a broken integration.
 */

let mongo: MongoMemoryServer;
let GmailConnection: typeof import('@/models/Gmail/gmailConnection.model').default;
let GmailLead: typeof import('@/models/Gmail/gmailLead.model').default;
let Funnel: typeof import('@/models/Funnel/funnel.model').default;
let Course: typeof import('@/models/Courses/course.model').default;
let processMailbox: typeof import('@/services/Gmail/gmailLeadProcessor').processMailbox;

const sendMock = vi.hoisted(() => vi.fn());
const getMessageMock = vi.hoisted(() => vi.fn());
const listAddedMock = vi.hoisted(() => vi.fn());

vi.mock('@/services/Msg91/sendMsg91Otp.service', () => ({ sendMsg91WaTemplate: sendMock }));

const getAccessTokenMock = vi.hoisted(() => vi.fn());

vi.mock('@/services/Gmail/gmailClient', async (importOriginal) => {
    const actual: any = await importOriginal();
    return {
        ...actual, // extractAddress and GmailReauthRequiredError stay real
        getAccessToken: getAccessTokenMock,
        startWatch: vi.fn().mockResolvedValue({ historyId: '999', expiration: new Date(Date.now() + 6 * 86400000) }),
        getMessage: getMessageMock,
        listAddedMessageIds: listAddedMock
    };
});

const MAILBOX = 'ankan12000220057@gmail.com';
const TRIGGER = 'info@pregnancy101.in';
const COURSE_ID = new mongoose.Types.ObjectId();
const MARATHI_COURSE_ID = new mongoose.Types.ObjectId();
const ok = () => ({ success: true, status: 200, message: 'sent', data: {} });

const FORM_EMAIL = `Framer Logo

You've just received a new submission.

Name: Priyanshi
Whatsapp Number: 9074253011
Email: radheyadav47861@gmail.com
Location: First Trimester (1-12 weeks)
my-checkbox: value`;

/** A Gmail message as the client would return it. */
const message = (over: Record<string, any> = {}) => ({
    id: 'msg-1',
    threadId: 't-1',
    headers: { from: `"P101 Leads" <${TRIGGER}>`, subject: 'New submission' },
    text: FORM_EMAIL,
    html: null,
    snippet: 'New submission',
    ...over
});

beforeAll(async () => {
    process.env.MSG91_WA_INBOUND_LEAD_TEMPLATE = 'inbound_lead';
    process.env.LINK_BASE_URL = 'https://app.pregnancy101.in';
    process.env.GMAIL_LEAD_DEFAULT_FUNNEL_SLUG = 'prenatal-onwards-program';

    mongo = await MongoMemoryServer.create();
    await mongoose.connect(mongo.getUri());

    GmailConnection = (await import('@/models/Gmail/gmailConnection.model')).default;
    GmailLead = (await import('@/models/Gmail/gmailLead.model')).default;
    Funnel = (await import('@/models/Funnel/funnel.model')).default;
    Course = (await import('@/models/Courses/course.model')).default;
    processMailbox = (await import('@/services/Gmail/gmailLeadProcessor')).processMailbox;
}, 120000);

afterAll(async () => {
    await mongoose.disconnect();
    await mongo?.stop();
});

beforeEach(async () => {
    sendMock.mockReset();
    sendMock.mockResolvedValue(ok());
    getMessageMock.mockReset();
    getMessageMock.mockResolvedValue(message());
    listAddedMock.mockReset();
    listAddedMock.mockResolvedValue({ ids: ['msg-1'], historyId: '1001', expired: false });
    getAccessTokenMock.mockReset();
    getAccessTokenMock.mockResolvedValue('token');

    await Promise.all([
        GmailConnection.deleteMany({}), GmailLead.deleteMany({}),
        Funnel.deleteMany({}), Course.deleteMany({})
    ]);

    // BOTH funnels, matching production. With only one there is nothing to
    // choose between, so the interesting decision — "no course mentioned, so
    // send English" — would never be exercised.
    await (Course as any).collection.insertMany([
        { _id: COURSE_ID, title: 'P101 Prenatal Onwards Care - English' },
        { _id: MARATHI_COURSE_ID, title: 'P101 Prenatal Onwards Care - Marathi' }
    ]);
    // Distinct share_tokens: the model has a unique index on it, and a raw
    // insert bypasses the default that would normally populate it.
    await (Funnel as any).collection.insertMany([
        { slug: 'prenatal-onwards-program', course_id: COURSE_ID, status: 'published', share_token: 'tok-en' },
        { slug: 'test-2', course_id: MARATHI_COURSE_ID, status: 'published', share_token: 'tok-mr' }
    ]);

    await GmailConnection.create({
        email: MAILBOX,
        refresh_token: 'refresh',
        trigger_senders: [TRIGGER],
        last_history_id: '1000',
        is_active: true
    } as any);
});

describe('the happy path', () => {
    test('messages the lead with her name and the funnel slug', async () => {
        const result = await processMailbox(MAILBOX);

        expect(result).toMatchObject({ processed: 1, sent: 1 });
        expect(sendMock).toHaveBeenCalledTimes(1);

        const [phone, template, options] = sendMock.mock.calls[0] as any[];
        expect(phone).toBe('919074253011');
        expect(template).toBe('inbound_lead');
        expect(options.bodyValues).toEqual(['Priyanshi']);
        // The button carries the slug — the only dynamic part an approved URL
        // button allows.
        expect(options.buttonValue).toBe('prenatal-onwards-program');
    });

    test('records what it did, including which signal chose the funnel', async () => {
        await processMailbox(MAILBOX);

        const lead: any = await GmailLead.findOne({ gmail_message_id: 'msg-1' }).lean();
        expect(lead.status).toBe('sent');
        expect(lead.lead_name).toBe('Priyanshi');
        expect(lead.lead_phone).toBe('919074253011');
        expect(lead.funnel_slug).toBe('prenatal-onwards-program');
        // No course named in a form submission -> the default, not a guess.
        expect(lead.funnel_reason).toBe('default');
        expect(lead.sent_at).toBeTruthy();
    });

    test('advances the history cursor so the same window is not re-read forever', async () => {
        await processMailbox(MAILBOX);

        const connection: any = await GmailConnection.findOne({ email: MAILBOX }).lean();
        expect(connection.last_history_id).toBe('1001');
    });
});

describe('choosing the funnel, end to end', () => {
    test('a Marathi enquiry gets the Marathi funnel', async () => {
        getMessageMock.mockResolvedValue(message({ text: `${FORM_EMAIL}\nMessage: मला माहिती हवी आहे` }));

        await processMailbox(MAILBOX);

        const [, , options] = sendMock.mock.calls[0] as any[];
        expect(options.buttonValue).toBe('test-2');
        expect((await GmailLead.findOne({}).lean() as any).funnel_reason).toBe('script');
    });

    test('an enquiry naming English gets the English funnel', async () => {
        getMessageMock.mockResolvedValue(message({ text: `${FORM_EMAIL}\nMessage: do you have English classes?` }));

        await processMailbox(MAILBOX);

        expect((sendMock.mock.calls[0] as any[])[2].buttonValue).toBe('prenatal-onwards-program');
        expect((await GmailLead.findOne({}).lean() as any).funnel_reason).toBe('course_name');
    });
});

describe('idempotency — the same email must never send twice', () => {
    test('a redelivered push sends once', async () => {
        // Pub/Sub guarantees at-least-once, so this is the normal case, not an
        // edge case.
        await processMailbox(MAILBOX);
        await processMailbox(MAILBOX);
        await processMailbox(MAILBOX);

        expect(sendMock).toHaveBeenCalledTimes(1);
        expect(await GmailLead.countDocuments({ gmail_message_id: 'msg-1' })).toBe(1);
    });

    test('two pushes racing in parallel still send once', async () => {
        // The unique-indexed claim is the lock. Application-level "check then
        // write" could not close this: both would read "not handled" before
        // either wrote.
        await Promise.all([processMailbox(MAILBOX), processMailbox(MAILBOX), processMailbox(MAILBOX)]);

        expect(sendMock).toHaveBeenCalledTimes(1);
    });

    test('an overlapping history window re-listing an old id sends nothing new', async () => {
        await processMailbox(MAILBOX);
        sendMock.mockClear();

        listAddedMock.mockResolvedValue({ ids: ['msg-1', 'msg-2'], historyId: '1002', expired: false });
        getMessageMock.mockImplementation(async (_t: string, id: string) => message({ id }));

        await processMailbox(MAILBOX);

        // Only the genuinely new one.
        expect(sendMock).toHaveBeenCalledTimes(1);
    });
});

describe('the sender filter is the only thing between an email and a phone', () => {
    test('a sender not on the list is skipped and recorded', async () => {
        getMessageMock.mockResolvedValue(message({ headers: { from: 'newsletter@spam.com', subject: 'Sale' } }));

        await processMailbox(MAILBOX);

        expect(sendMock).not.toHaveBeenCalled();
        const lead: any = await GmailLead.findOne({ gmail_message_id: 'msg-1' }).lean();
        expect(lead.status).toBe('skipped');
        expect(lead.skip_reason).toMatch(/sender/i);
    });

    test('a lookalike domain does not match', async () => {
        // info@pregnancy101.in.evil.com must not satisfy an info@pregnancy101.in
        // rule, which a substring check would have allowed.
        getMessageMock.mockResolvedValue(message({
            headers: { from: `<info@pregnancy101.in.evil.com>`, subject: 'New submission' }
        }));

        await processMailbox(MAILBOX);

        expect(sendMock).not.toHaveBeenCalled();
    });

    test('the display name is ignored, the real address is what counts', async () => {
        getMessageMock.mockResolvedValue(message({
            headers: { from: `"${TRIGGER}" <attacker@evil.com>`, subject: 'New submission' }
        }));

        await processMailbox(MAILBOX);

        expect(sendMock).not.toHaveBeenCalled();
    });

    test('an empty trigger list messages nobody', async () => {
        // Connecting a mailbox must not, by itself, start messaging people.
        await GmailConnection.updateOne({ email: MAILBOX }, { $set: { trigger_senders: [] } });

        await processMailbox(MAILBOX);

        expect(sendMock).not.toHaveBeenCalled();
    });
});

describe('refuses to send a half-formed message', () => {
    test('no phone in the email', async () => {
        getMessageMock.mockResolvedValue(message({ text: 'Name: Priyanshi\nEmail: x@y.com' }));

        await processMailbox(MAILBOX);

        expect(sendMock).not.toHaveBeenCalled();
        const lead: any = await GmailLead.findOne({}).lean();
        expect(lead.skip_reason).toMatch(/phone/i);
        // What we DID find is kept, so a format we cannot read is a fixable row
        // rather than silence.
        expect(lead.parsed_fields.name).toBe('Priyanshi');
    });

    test('no name in the email', async () => {
        getMessageMock.mockResolvedValue(message({ text: 'Whatsapp Number: 9074253011' }));

        await processMailbox(MAILBOX);

        expect(sendMock).not.toHaveBeenCalled();
        expect((await GmailLead.findOne({}).lean() as any).skip_reason).toMatch(/name/i);
    });

    test('no published funnel to link to', async () => {
        await Funnel.deleteMany({});

        await processMailbox(MAILBOX);

        expect(sendMock).not.toHaveBeenCalled();
        expect((await GmailLead.findOne({}).lean() as any).skip_reason).toMatch(/funnel/i);
    });
});

describe('failures are recorded rather than lost', () => {
    test('a failed MSG91 send is marked failed with the reason', async () => {
        sendMock.mockResolvedValue({ success: false, status: 401, message: 'IP not whitelisted', data: {} });

        await processMailbox(MAILBOX);

        const lead: any = await GmailLead.findOne({}).lean();
        expect(lead.status).toBe('failed');
        expect(lead.error).toMatch(/IP not whitelisted/);
    });

    test('a Gmail fetch failure is retried rather than permanently lost', async () => {
        // Nothing was sent, so this message is safe to retry — and must be.
        // Claiming a row here would let the unique index block it forever,
        // turning one transient blip into a permanently lost enquiry.
        getMessageMock.mockRejectedValue(new Error('gmail 500'));

        await expect(processMailbox(MAILBOX)).resolves.toBeTruthy();

        expect(sendMock).not.toHaveBeenCalled();
        expect(await GmailLead.countDocuments({})).toBe(0);

        // Next pass succeeds and the lead is processed normally.
        getMessageMock.mockResolvedValue(message());
        await processMailbox(MAILBOX);
        expect(sendMock).toHaveBeenCalledTimes(1);
    });

    test('one bad message does not stop the others in the same pass', async () => {
        listAddedMock.mockResolvedValue({ ids: ['bad-1', 'good-1'], historyId: '1001', expired: false });
        getMessageMock.mockImplementation(async (_t: string, id: string) => {
            if (id === 'bad-1') throw new Error('gmail 500');
            return message({ id });
        });

        await processMailbox(MAILBOX);

        expect(sendMock).toHaveBeenCalledTimes(1);
    });

    test('an expired history window re-anchors instead of retrying forever', async () => {
        listAddedMock.mockResolvedValue({ ids: [], historyId: null, expired: true });

        await processMailbox(MAILBOX);

        const connection: any = await GmailConnection.findOne({ email: MAILBOX }).lean();
        expect(connection.last_history_id).toBe('999'); // from the re-anchor
        expect(connection.last_error).toMatch(/history expired/i);
    });
});

describe('an unknown or disabled mailbox', () => {
    test('a push for a mailbox we do not know does nothing', async () => {
        const result = await processMailbox('someone-else@gmail.com');

        expect(result).toEqual({ processed: 0, sent: 0, skipped: 0 });
        expect(sendMock).not.toHaveBeenCalled();
    });

    test('a deactivated connection is ignored', async () => {
        await GmailConnection.updateOne({ email: MAILBOX }, { $set: { is_active: false } });

        await processMailbox(MAILBOX);

        expect(sendMock).not.toHaveBeenCalled();
    });
});


describe('a dead refresh token is surfaced, not swallowed', () => {
    test('marks the connection as needing a reconnect', async () => {
        // On a personal @gmail.com with the OAuth app still in "Testing",
        // Google expires the refresh token every 7 days. This will happen on a
        // weekly cycle, so it has to be loud rather than a log line.
        const { GmailReauthRequiredError } = await import('@/services/Gmail/gmailClient');
        getAccessTokenMock.mockRejectedValue(new GmailReauthRequiredError('Token has been expired or revoked.'));

        const result = await processMailbox(MAILBOX);

        expect(result).toEqual({ processed: 0, sent: 0, skipped: 0 });
        const connection: any = await GmailConnection.findOne({ email: MAILBOX }).lean();
        expect(connection.needs_reconnect).toBe(true);
        expect(connection.last_error).toMatch(/reconnected/i);
    });

    test('sends nothing while in that state', async () => {
        const { GmailReauthRequiredError } = await import('@/services/Gmail/gmailClient');
        getAccessTokenMock.mockRejectedValue(new GmailReauthRequiredError('invalid_grant'));

        await processMailbox(MAILBOX);

        expect(sendMock).not.toHaveBeenCalled();
    });

    test('a TRANSIENT token failure is not mistaken for a dead token', async () => {
        // A 500 from Google is worth retrying; flagging it for reconnection
        // would send someone to re-authorise a mailbox that is perfectly fine.
        getAccessTokenMock.mockRejectedValue(new Error('socket hang up'));

        await expect(processMailbox(MAILBOX)).rejects.toThrow(/socket hang up/);

        const connection: any = await GmailConnection.findOne({ email: MAILBOX }).lean();
        expect(connection.needs_reconnect).toBeFalsy();
    });
});


describe('a reconnect must not drop the backlog', () => {
    /**
     * The weekly reality of an OAuth app in "Testing": the refresh token dies
     * after 7 days, mail keeps arriving, and someone reconnects hours or days
     * later. Everything that landed in the gap is still sitting in Gmail and
     * must still be processed — so the history cursor has to survive the
     * reconnect rather than being reset to "now".
     */
    test('the cursor is preserved so gap messages are still read', async () => {
        // Simulate the state after a reconnect: connection alive, cursor intact.
        await GmailConnection.updateOne({ email: MAILBOX }, { $set: { last_history_id: '1000', needs_reconnect: false } });

        // Gmail reports two messages added since that old cursor — i.e. mail
        // that arrived while we were locked out.
        listAddedMock.mockResolvedValue({ ids: ['gap-1', 'gap-2'], historyId: '1050', expired: false });
        getMessageMock.mockImplementation(async (_t: string, id: string) => message({ id }));

        const result = await processMailbox(MAILBOX);

        expect(result.processed).toBe(2);
        expect(sendMock).toHaveBeenCalledTimes(2);
        // And the cursor advances only after the pass completes.
        const c: any = await GmailConnection.findOne({ email: MAILBOX }).lean();
        expect(c.last_history_id).toBe('1050');
    });

    test('a token failure leaves the cursor untouched for the next attempt', async () => {
        const { GmailReauthRequiredError } = await import('@/services/Gmail/gmailClient');
        getAccessTokenMock.mockRejectedValue(new GmailReauthRequiredError('Token has been expired or revoked.'));

        await processMailbox(MAILBOX);

        // Unchanged from the seed value — so once reconnected, the same window
        // is re-read and nothing in the gap is skipped.
        const c: any = await GmailConnection.findOne({ email: MAILBOX }).lean();
        expect(c.last_history_id).toBe('1000');
        expect(c.needs_reconnect).toBe(true);
    });
});
