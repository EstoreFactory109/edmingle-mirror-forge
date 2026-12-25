import { describe, test, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';

/**
 * A class link from send → MSG91 delivery report → retry / support alert,
 * against a real Mongo. Only the HTTP call to MSG91 is stubbed.
 */

const post = vi.hoisted(() => vi.fn());
vi.mock('axios', () => ({ default: { post } }));

process.env.MSG91_AUTH_KEY = 'test-key';
process.env.MSG91_WA_INTEGRATED_NUMBER = '919999999999';
process.env.MSG91_WA_CLASS_LINK_FAILED_TEMPLATE = 'class_link_failed_alert';

let mongo: MongoMemoryServer;
let sendMsg91WaTemplate: typeof import('@/services/Msg91/sendMsg91Otp.service').sendMsg91WaTemplate;
let withClassLinkContext: typeof import('@/services/Msg91/sendContext').withClassLinkContext;
let handleDeliveryReports: typeof import('@/services/Msg91/deliveryReport').handleDeliveryReports;
let processClassLinkFailures: typeof import('@/services/Msg91/classLinkFailure').processClassLinkFailures;
let retryManually: typeof import('@/services/Msg91/classLinkFailure').retryManually;
let WhatsappLog: typeof import('@/models/AuditLog/whatsappLog.model').default;

const STUDENT = '919000000001';
const SUPPORT = '918460603870';
const LINK = 'https://zoom.us/j/123';
let requestCounter = 0;

/** MSG91 accepts every send and hands back a fresh request id. */
const accept = () => post.mockImplementation(async () => ({ status: 200, data: { status: 'success', hasError: false, request_id: `req-${++requestCounter}` } }));

const sendClassLink = (classStartAt: Date | null) =>
    withClassLinkContext({
        course: 'Pregnancy 101',
        batch: 'Morning',
        classTime: 'Mon 14 Dec, 7:00 AM',
        classStartAt,
        link: LINK,
        recipients: [{ phone: STUDENT, name: 'Asha Rao', studentId: 's1' }]
    }, () => sendMsg91WaTemplate(STUDENT, 'class_reminder', { bodyValues: [LINK] }));

/** The phone numbers MSG91 was asked to message, in order. */
const recipients = () => post.mock.calls.map(([, body]: any) => body?.payload?.template?.to_and_components?.[0]?.to?.[0] ?? body?.recipient_number);

beforeAll(async () => {
    mongo = await MongoMemoryServer.create();
    await mongoose.connect(mongo.getUri());
    ({ sendMsg91WaTemplate } = await import('@/services/Msg91/sendMsg91Otp.service'));
    ({ withClassLinkContext } = await import('@/services/Msg91/sendContext'));
    ({ handleDeliveryReports } = await import('@/services/Msg91/deliveryReport'));
    ({ processClassLinkFailures, retryManually } = await import('@/services/Msg91/classLinkFailure'));
    WhatsappLog = (await import('@/models/AuditLog/whatsappLog.model')).default;
}, 120000);

afterAll(async () => {
    await mongoose.disconnect();
    await mongo?.stop();
});

beforeEach(async () => {
    await mongoose.connection.db!.dropDatabase();
    post.mockReset();
    accept();
});

describe('class link delivery failures', () => {
    test('a send is "accepted" until MSG91 reports the real outcome, which then shows on the log', async () => {
        await sendClassLink(null);
        const row: any = await WhatsappLog.findOne().lean();
        expect(row.status).toBe('accepted');
        expect(row.context).toMatchObject({ kind: 'class_link', student_name: 'Asha Rao', course: 'Pregnancy 101', phone_key: '9000000001' });
        expect(row.payload).toEqual({ template: 'class_reminder', options: { bodyValues: [LINK] } });

        await handleDeliveryReports({ requestId: row.requestId, status: 'Failed by Meta', reason: '131026 - Message undeliverable', customerNumber: STUDENT });
        const after: any = await WhatsappLog.findById(row._id).lean();
        expect(after).toMatchObject({ status: 'failed', success: false, failure_code: '131026' });

        // A late "sent" report does not hide the failure.
        await handleDeliveryReports({ requestId: row.requestId, status: 'sent' });
        expect((await WhatsappLog.findById(row._id).lean() as any).status).toBe('failed');
    });

    test('a permanent failure alerts support once, with the student, course, time, link and reason', async () => {
        await sendClassLink(null);
        const row: any = await WhatsappLog.findOne().lean();
        await handleDeliveryReports({ requestId: row.requestId, status: 'failed', reason: '131026 - Message undeliverable' });

        await processClassLinkFailures(new Date());
        await processClassLinkFailures(new Date()); // a second sweep sends nothing more

        expect(recipients()).toEqual([STUDENT, SUPPORT]);
        const alert = post.mock.calls[1][1].payload.template;
        expect(alert.name).toBe('class_link_failed_alert');
        expect(Object.values(alert.to_and_components[0].components).map((c: any) => c.value)).toEqual([
            'Asha Rao', '+91 90000 00001', 'Pregnancy 101 - Morning', 'Mon 14 Dec, 7:00 AM', LINK,
            'this number is not on WhatsApp, or her WhatsApp app is too old or not set up fully'
        ]);
        expect((await WhatsappLog.findById(row._id).lean() as any).support_alerted_at).toBeInstanceOf(Date);
    });

    test('a temporary failure is retried 3 times, then support is told', async () => {
        await sendClassLink(null);
        let t = Date.now();
        for (let i = 0; i < 4; i++) {
            const latest: any = await WhatsappLog.findOne({ 'context.phone_key': '9000000001' }).sort({ createdAt: -1 }).lean();
            expect(latest.attempt).toBe(i + 1);
            await handleDeliveryReports({ requestId: latest.requestId, status: 'failed', reason: '131000 - Something went wrong' });
            t += 11 * 60_000; // past the longest retry delay
            await processClassLinkFailures(new Date(t));
        }

        expect(recipients()).toEqual([STUDENT, STUDENT, STUDENT, STUDENT, SUPPORT]);
        const reason = post.mock.calls[4][1].payload.template.to_and_components[0].components.body_6.value;
        expect(reason).toBe('WhatsApp kept failing after 3 tries (WhatsApp had a temporary problem on their side)');
        const retries: any[] = await WhatsappLog.find({ retry_of: { $ne: null } }).lean();
        expect(retries.map((r) => r.attempt)).toEqual([2, 3, 4]);
    });

    test('a retry that gets delivered ends it: no alert', async () => {
        await sendClassLink(null);
        const first: any = await WhatsappLog.findOne().lean();
        await handleDeliveryReports({ requestId: first.requestId, status: 'failed', reason: '130429 rate limit hit' });
        await processClassLinkFailures(new Date(Date.now() + 3 * 60_000));

        const retry: any = await WhatsappLog.findOne({ attempt: 2 }).lean();
        await handleDeliveryReports({ requestId: retry.requestId, status: 'delivered' });
        await processClassLinkFailures(new Date(Date.now() + 30 * 60_000));

        expect(recipients()).toEqual([STUDENT, STUDENT]);
    });

    test('an OTP is never stored, retried or alerted', async () => {
        await sendMsg91WaTemplate(STUDENT, 'otp_template', { bodyValues: ['123456'] });
        // Ordinary sends still log in the background, as before.
        let row: any = null;
        for (let i = 0; i < 50 && !row; i++) {
            row = await WhatsappLog.findOne({ template: 'otp_template' }).lean(); // its own row, not a late background write from an earlier test
            if (!row) await new Promise((r) => setTimeout(r, 20));
        }
        expect(row.payload ?? null).toBeNull(); // the OTP is not stored
        await handleDeliveryReports({ requestId: row.requestId, status: 'failed', reason: '131026' });
        await processClassLinkFailures(new Date(Date.now() + 60 * 60_000));
        expect(recipients()).toEqual([STUDENT]);
    });

    test('an admin can re-send a failed class link by hand, once, and the sweep then leaves it alone', async () => {
        await sendClassLink(null);
        const row: any = await WhatsappLog.findOne().lean();
        await handleDeliveryReports({ requestId: row.requestId, status: 'failed', reason: '131000 - Something went wrong' });

        const [first, second] = await Promise.all([retryManually(String(row._id)), retryManually(String(row._id))]);
        expect([first.ok, second.ok].sort()).toEqual([false, true]); // a double click sends once

        const resend: any = await WhatsappLog.findOne({ retry_of: row._id }).lean();
        expect(resend).toMatchObject({ attempt: 2, status: 'accepted', payload: { template: 'class_reminder' } });

        await processClassLinkFailures(new Date(Date.now() + 30 * 60_000));
        expect(recipients()).toEqual([STUDENT, STUDENT]); // no automatic retry or alert on top
    });

    test('a class link can be re-sent by hand at any status, even after it was delivered', async () => {
        await sendClassLink(null);
        const row: any = await WhatsappLog.findOne().lean();
        await handleDeliveryReports({ requestId: row.requestId, status: 'delivered' });

        expect(await retryManually(String(row._id))).toMatchObject({ ok: true });
        expect(recipients()).toEqual([STUDENT, STUDENT]);
    });

    test('a renewal reminder dropped by WhatsApp is retried (no support alert), and can be re-sent by hand', async () => {
        await sendMsg91WaTemplate(STUDENT, 'renewal_remainder', { bodyValues: ['Pregnancy 101', 'https://app/renew'] });
        let row: any = null;
        for (let i = 0; i < 50 && !row; i++) {
            row = await WhatsappLog.findOne({ template: 'renewal_remainder' }).lean(); // its own row, not a late background write from an earlier test
            if (!row) await new Promise((r) => setTimeout(r, 20));
        }
        expect(row.payload).toEqual({ template: 'renewal_remainder', options: { bodyValues: ['Pregnancy 101', 'https://app/renew'] } });
        await handleDeliveryReports({ requestId: row.requestId, status: 'failed', reason: 'Message dropped due to TTL for the template passed' });

        // Due 5 minutes after the failure, moved to 9 AM IST if that is at night.
        const failed: any = await WhatsappLog.findById(row._id).lean();
        const ist = new Date(new Date(failed.status_at).getTime() + 5 * 60_000 + 5.5 * 3600_000);
        const h = ist.getUTCHours();
        const due = new Date(new Date(failed.status_at).getTime() + 5 * 60_000 + (h >= 9 && h < 21 ? 0 : 12 * 3600_000));
        await processClassLinkFailures(new Date(due.getTime() + 60_000));
        // a later sweep sends nothing more for the same failure
        await processClassLinkFailures(new Date(due.getTime() + 2 * 60_000));
        expect(recipients()).toEqual([STUDENT, STUDENT]);
        const resend: any = await WhatsappLog.findOne({ retry_of: row._id }).lean();
        expect(resend).toMatchObject({ attempt: 2, template: 'renewal_remainder' });

        expect(await retryManually(String(resend._id))).toMatchObject({ ok: true });
        expect(recipients()).toEqual([STUDENT, STUDENT, STUDENT]);
    });

    test('an OTP cannot be re-sent by hand', async () => {
        await sendMsg91WaTemplate(STUDENT, 'otp_template', { bodyValues: ['123456'] });
        let row: any = null;
        for (let i = 0; i < 50 && !row; i++) {
            row = await WhatsappLog.findOne({ template: 'otp_template' }).lean(); // its own row, not a late background write from an earlier test
            if (!row) await new Promise((r) => setTimeout(r, 20));
        }
        expect(await retryManually(String(row._id))).toMatchObject({ ok: false });
        expect(recipients()).toEqual([STUDENT]);
    });
});
