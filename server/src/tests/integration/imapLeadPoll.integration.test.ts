import { describe, test, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';

/**
 * The IMAP transport, against a real Mongo with only IMAP and MSG91 stubbed.
 *
 * The behaviours that matter are the ones that differ from the push path:
 * the UID cursor (which replaces Gmail's history id), never back-filling an
 * inbox on first run, and surviving a mailbox whose UIDVALIDITY changed. The
 * downstream pipeline is shared code and already covered by the Gmail tests,
 * so the assertions here stay on the transport seam.
 */

let mongo: MongoMemoryServer;
let GmailConnection: typeof import('@/models/Gmail/gmailConnection.model').default;
let GmailLead: typeof import('@/models/Gmail/gmailLead.model').default;
let Funnel: typeof import('@/models/Funnel/funnel.model').default;
let Course: typeof import('@/models/Courses/course.model').default;
let service: any;

const sendMock = vi.hoisted(() => vi.fn());
const fetchNewMock = vi.hoisted(() => vi.fn());

vi.mock('@/services/Msg91/sendMsg91Otp.service', () => ({ sendMsg91WaTemplate: sendMock }));
vi.mock('@/services/Gmail/imapClient', async (importOriginal) => {
    const actual: any = await importOriginal();
    return { ...actual, isImapConfigured: () => true, fetchNewMessages: fetchNewMock };
});

const MAILBOX = 'ankan12000220057@gmail.com';
const TRIGGER = 'formresponses@netlify.com';
const COURSE_ID = new mongoose.Types.ObjectId();
const ok = () => ({ success: true, status: 200, message: 'sent', data: {} });

const BODY = `You've just received a new submission.
Name: Priyanshi
Whatsapp Number: 9074253011
Email: radheyadav47861@gmail.com`;

const msg = (over: Record<string, any> = {}) => ({
    id: '<abc123@mail.netlify.com>', uid: 101, from: TRIGGER,
    subject: 'P101 - New Inquiry', text: BODY, html: null, ...over
});

beforeAll(async () => {
    process.env.IMAP_USER = MAILBOX;
    process.env.IMAP_APP_PASSWORD = 'test-app-password';
    process.env.MSG91_WA_INBOUND_LEAD_TEMPLATE = 'inbound_lead_template';
    process.env.LINK_BASE_URL = 'https://app.pregnancy101.in';
    process.env.GMAIL_LEAD_DEFAULT_FUNNEL_SLUG = 'prenatal-onwards-program';

    mongo = await MongoMemoryServer.create();
    await mongoose.connect(mongo.getUri());

    GmailConnection = (await import('@/models/Gmail/gmailConnection.model')).default;
    GmailLead = (await import('@/models/Gmail/gmailLead.model')).default;
    Funnel = (await import('@/models/Funnel/funnel.model')).default;
    Course = (await import('@/models/Courses/course.model')).default;
    service = (await import('@/services/BackgroundAutomation/imapLeadPoll.service')).ImapLeadPollService.getInstance();
}, 120000);

afterAll(async () => {
    await mongoose.disconnect();
    await mongo?.stop();
});

beforeEach(async () => {
    sendMock.mockReset();
    sendMock.mockResolvedValue(ok());
    fetchNewMock.mockReset();

    await Promise.all([
        GmailConnection.deleteMany({}), GmailLead.deleteMany({}),
        Funnel.deleteMany({}), Course.deleteMany({})
    ]);
    await (Course as any).collection.insertOne({ _id: COURSE_ID, title: 'P101 Prenatal Onwards Care - English' });
    await (Funnel as any).collection.insertOne({
        slug: 'prenatal-onwards-program', course_id: COURSE_ID, status: 'published', share_token: 'tok-en'
    });
});

const connect = (over: Record<string, unknown> = {}) =>
    GmailConnection.create({
        email: MAILBOX, refresh_token: 'imap', trigger_senders: [TRIGGER],
        is_active: true, imap_uid_validity: '9', imap_last_uid: 100, ...over
    } as any);

describe('first run must never back-fill the inbox', () => {
    test('anchors at the end and sends nothing', async () => {
        // The worst thing this feature could do is WhatsApp everyone who ever
        // filled the form, so a fresh mailbox starts from "now".
        fetchNewMock.mockResolvedValue({ messages: [], uidValidity: '9', lastUid: 500, reset: true });

        const result = await service.pollOnce();

        expect(result.sent).toBe(0);
        expect(sendMock).not.toHaveBeenCalled();
        const c: any = await GmailConnection.findOne({ email: MAILBOX }).lean();
        expect(c.imap_last_uid).toBe(500);
    });

    test('the auto-created connection has an EMPTY trigger list', async () => {
        // Switching transports must not by itself start messaging people.
        fetchNewMock.mockResolvedValue({ messages: [], uidValidity: '9', lastUid: 500, reset: true });

        await service.pollOnce();

        const c: any = await GmailConnection.findOne({ email: MAILBOX }).lean();
        expect(c.trigger_senders).toEqual([]);
    });
});

describe('normal polling', () => {
    test('sends for a triggered sender and advances the cursor', async () => {
        await connect();
        fetchNewMock.mockResolvedValue({ messages: [msg()], uidValidity: '9', lastUid: 101, reset: false });

        const result = await service.pollOnce();

        expect(result).toMatchObject({ processed: 1, sent: 1 });
        const [phone, template, options] = sendMock.mock.calls[0] as any[];
        expect(phone).toBe('919074253011');
        expect(template).toBe('inbound_lead_template');
        expect(options.bodyValues).toEqual(['Priyanshi']);
        expect(options.buttonValue).toBe('prenatal-onwards-program');

        const c: any = await GmailConnection.findOne({ email: MAILBOX }).lean();
        expect(c.imap_last_uid).toBe(101);
    });

    test('an untriggered sender is skipped and recorded', async () => {
        await connect();
        fetchNewMock.mockResolvedValue({
            messages: [msg({ from: 'newsletter@spam.com' })], uidValidity: '9', lastUid: 101, reset: false
        });

        await service.pollOnce();

        expect(sendMock).not.toHaveBeenCalled();
        const lead: any = await GmailLead.findOne({}).lean();
        expect(lead.status).toBe('skipped');
        expect(lead.skip_reason).toMatch(/sender/i);
    });

    test('the same Message-ID is never sent twice, even across polls', async () => {
        // IMAP re-delivers on any cursor replay; the claim is what stops a
        // second WhatsApp to the same person.
        await connect();
        fetchNewMock.mockResolvedValue({ messages: [msg()], uidValidity: '9', lastUid: 101, reset: false });

        await service.pollOnce();
        // Second poll re-delivers the same UID and Message-ID, as a cursor
        // replay after a crash would.
        await service.pollOnce();

        expect(sendMock).toHaveBeenCalledTimes(1);
        expect(await GmailLead.countDocuments({})).toBe(1);
    });
});

describe('a recreated mailbox does not replay history', () => {
    test('UIDVALIDITY change re-anchors instead of re-sending everything', async () => {
        await connect();
        fetchNewMock.mockResolvedValue({ messages: [], uidValidity: '77', lastUid: 900, reset: true });

        await service.pollOnce();

        expect(sendMock).not.toHaveBeenCalled();
        const c: any = await GmailConnection.findOne({ email: MAILBOX }).lean();
        expect(c.imap_uid_validity).toBe('77');
        expect(c.imap_last_uid).toBe(900);
    });
});

describe('a rejected App Password is surfaced, not retried forever', () => {
    test('flags needs_reconnect and stops', async () => {
        await connect();
        const { ImapAuthFailedError } = await import('@/services/Gmail/imapClient');
        fetchNewMock.mockRejectedValue(new ImapAuthFailedError('AUTHENTICATIONFAILED'));

        const result = await service.pollOnce();

        expect(result.sent).toBe(0);
        const c: any = await GmailConnection.findOne({ email: MAILBOX }).lean();
        expect(c.needs_reconnect).toBe(true);
        expect(c.last_error).toMatch(/authentication failed/i);
    });

    test('the cursor is left alone so nothing is skipped once fixed', async () => {
        await connect();
        const { ImapAuthFailedError } = await import('@/services/Gmail/imapClient');
        fetchNewMock.mockRejectedValue(new ImapAuthFailedError('AUTHENTICATIONFAILED'));

        await service.pollOnce();

        const c: any = await GmailConnection.findOne({ email: MAILBOX }).lean();
        expect(c.imap_last_uid).toBe(100);
    });
});

describe('an inactive connection is ignored', () => {
    test('sends nothing', async () => {
        await connect({ is_active: false });
        fetchNewMock.mockResolvedValue({ messages: [msg()], uidValidity: '9', lastUid: 101, reset: false });

        await service.pollOnce();

        expect(sendMock).not.toHaveBeenCalled();
    });
});
