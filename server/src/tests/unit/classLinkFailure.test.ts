import { describe, it, expect } from 'vitest';
import {
    decideFailure,
    isRetryable,
    toSimpleReason,
    buildSupportAlert,
    supportAlertText,
    RETRY_DELAYS_MS,
    CALLER_RETRY_GRACE_MS,
    decideGeneralFailure,
    nextAwakeTime,
} from '@/services/Msg91/classLinkFailure';
import { canMoveStatus, parseReports, maskBody, looksLikeDeliveryReport } from '@/services/Msg91/deliveryReport';
import { formatClassTime, istClassStart, phoneKey } from '@/services/Msg91/sendContext';

const NOW = new Date('2026-12-14T01:00:00.000Z'); // 6:30 AM IST
const min = (n: number) => n * 60_000;
const noFacts = { hasLaterSend: false, alreadyAlerted: false, failedSendsForClass: 1, now: NOW };
const ctx = (classStartAt: Date | null = new Date(NOW.getTime() + min(30))) => ({
    kind: 'class_link',
    phone_key: '9000000001',
    student_id: 's1',
    student_name: 'Asha Rao',
    course: 'Pregnancy 101',
    batch: 'Morning 7 AM',
    class_time: 'Mon 14 Dec, 7:00 AM',
    class_start_at: classStartAt,
    link: 'https://zoom.us/j/123'
});
const row = (over: Record<string, any> = {}) => ({
    attempt: 1,
    rejected_on_send: false,
    failure_code: '131000',
    failure_reason: '131000 - Something went wrong',
    status_at: NOW,
    createdAt: NOW,
    context: ctx(),
    ...over
});

describe('delivery reports', () => {
    it('reads MSG91 field-name variants, one object or a list', () => {
        const [a] = parseReports({ requestId: 'r1', status: 'Failed by Meta', reason: '131026 - Message undeliverable', customerNumber: '919000000001' });
        expect(a).toMatchObject({ requestId: 'r1', status: 'failed', failureCode: '131026', phone: '919000000001' });

        const list = parseReports([
            { request_id: 'r2', messageStatus: 'delivered' },
            { requestId: 'r3', eventName: 'read' },
            { requestId: 'r4', status: 'failed', failureReason: { code: 131049, title: 'ecosystem engagement' } }
        ]);
        expect(list.map((r) => r.status)).toEqual(['delivered', 'read', 'failed']);
        expect(list[2].failureCode).toBe('131049');
        expect(list[0].failureReason).toBeNull();
    });

    it('ignores a body that is not a report (an inbound reply)', () => {
        expect(parseReports({ customerNumber: '91900', text: 'hi', requestId: 'x' })).toEqual([]);
        expect(looksLikeDeliveryReport({ requestId: 'x', status: 'delivered' }, '')).toBe(true);
        expect(looksLikeDeliveryReport({ requestId: 'x', status: 'delivered' }, 'hello')).toBe(false);
    });

    it('never moves a status backwards', () => {
        expect(canMoveStatus('accepted', 'failed')).toBe(true);
        expect(canMoveStatus(undefined, 'delivered')).toBe(true);
        expect(canMoveStatus('sent', 'delivered')).toBe(true);
        expect(canMoveStatus('delivered', 'sent')).toBe(false);
        expect(canMoveStatus('delivered', 'failed')).toBe(false);
        expect(canMoveStatus('failed', 'delivered')).toBe(false);
        expect(canMoveStatus('read', 'delivered')).toBe(false);
    });

    it('masks phone numbers in the stored sample', () => {
        expect(maskBody({ customerNumber: '919876543210' })).toBe('{"customerNumber":"******3210"}');
    });
});

describe('retryable or not', () => {
    it('retries temporary WhatsApp and network problems only', () => {
        for (const code of ['130429', '131048', '131056', '131000', '131016', 'network', 'http_503']) {
            expect(isRetryable(code, '')).toBe(true);
        }
        for (const code of ['131026', '131049', '131050', '132001', 'invalid_phone', 'http_400', 'msg91_rejected', null]) {
            expect(isRetryable(code, 'whatever')).toBe(false);
        }
        expect(isRetryable(null, 'timeout of 10000ms exceeded')).toBe(true);
        expect(isRetryable(null, 'Message dropped due to TTL for the template passed')).toBe(true);
    });

    it('explains every failure in plain words', () => {
        expect(toSimpleReason('131026', '')).toMatch(/not on WhatsApp/);
        expect(toSimpleReason('131050', '')).toMatch(/turned off promotional/);
        // MSG91's real wording for a message left undelivered too long. It contains
        // the word "template" but is a timing problem, not a format problem.
        const ttl = 'Message dropped due to TTL for the template passed';
        expect(toSimpleReason(null, ttl)).toMatch(/switched off or had no internet/);
        expect(toSimpleReason(null, ttl)).not.toMatch(/message format|tech team/);
        expect(toSimpleReason('131049', '')).toMatch(/chose not to deliver/);
        expect(toSimpleReason('132015', '')).toMatch(/paused/);
        expect(toSimpleReason(null, 'Template does not exist')).toMatch(/not approved/);
        expect(toSimpleReason('131042', '')).toMatch(/payment problem/);
        expect(toSimpleReason('130429', '')).toMatch(/slow down/);
        expect(toSimpleReason('132001', '')).toMatch(/message format/);
        expect(toSimpleReason('msg91_rejected', '{"errors":"Insufficient balance"}')).toMatch(/balance/);
        expect(toSimpleReason('invalid_phone', '')).toMatch(/not a valid WhatsApp number/);
        expect(toSimpleReason(null, 'something odd')).toBe('WhatsApp could not deliver the message');
        // No codes in what support reads.
        expect(toSimpleReason('131026', '131026 - undeliverable')).not.toMatch(/\d{6}/);
    });
});

describe('decideFailure', () => {
    it('retries a temporary failure after 2, then 5, then 10 minutes', () => {
        expect(decideFailure(row(), noFacts)).toEqual({ action: 'wait', until: new Date(NOW.getTime() + RETRY_DELAYS_MS[0]) });
        const later = { ...noFacts, now: new Date(NOW.getTime() + min(2)) };
        expect(decideFailure(row(), later)).toEqual({ action: 'retry' });
        expect(decideFailure(row({ attempt: 2 }), later)).toMatchObject({ action: 'wait' });
        expect(decideFailure(row({ attempt: 3 }), { ...noFacts, now: new Date(NOW.getTime() + min(10)) })).toEqual({ action: 'retry' });
    });

    it('alerts support after 3 retries', () => {
        const d = decideFailure(row({ attempt: 4 }), { ...noFacts, now: new Date(NOW.getTime() + min(20)) });
        expect(d).toMatchObject({ action: 'alert' });
        expect((d as any).reason).toMatch(/after 3 tries/);
    });

    it('alerts straight away when a retry cannot help', () => {
        const d = decideFailure(row({ failure_code: '131026', failure_reason: 'undeliverable' }), noFacts);
        expect(d).toEqual({ action: 'alert', reason: 'this number is not on WhatsApp, or her WhatsApp app is too old or not set up fully' });
    });

    it('stops retrying once the class has started', () => {
        const d = decideFailure(row({ context: ctx(new Date(NOW.getTime() - min(1))) }), { ...noFacts, now: new Date(NOW.getTime() + min(2)) });
        expect(d).toMatchObject({ action: 'alert' });
        expect((d as any).reason).toMatch(/class has now started/);
    });

    it('keeps retrying when the class time is not known', () => {
        expect(decideFailure(row({ context: ctx(null) }), { ...noFacts, now: new Date(NOW.getTime() + min(2)) })).toEqual({ action: 'retry' });
    });

    it('leaves a refused first send to its sender, and alerts once the sender gives up', () => {
        const refused = row({ rejected_on_send: true, failure_code: 'network' });
        expect(decideFailure(refused, noFacts)).toMatchObject({ action: 'wait' });
        expect(decideFailure(refused, { ...noFacts, now: new Date(NOW.getTime() + CALLER_RETRY_GRACE_MS) })).toMatchObject({ action: 'alert' });
        expect(decideFailure(refused, { ...noFacts, failedSendsForClass: 4 })).toMatchObject({ action: 'alert' });
        // But one of OUR retries that was refused is ours to retry again.
        expect(decideFailure({ ...refused, attempt: 2 }, { ...noFacts, now: new Date(NOW.getTime() + min(5)) })).toEqual({ action: 'retry' });
    });

    it('does nothing when a later send or an earlier alert already covers it', () => {
        expect(decideFailure(row(), { ...noFacts, hasLaterSend: true })).toEqual({ action: 'superseded' });
        expect(decideFailure(row({ failure_code: '131026' }), { ...noFacts, alreadyAlerted: true })).toEqual({ action: 'already_alerted' });
    });
});

describe('support alert', () => {
    it('has everything support needs, in plain words, on single lines', () => {
        const alert = buildSupportAlert('919000000001', ctx() as any, 'this number is not on WhatsApp');
        expect(alert).toEqual({
            studentName: 'Asha Rao',
            phone: '+91 90000 00001',
            course: 'Pregnancy 101 - Morning 7 AM',
            classTime: 'Mon 14 Dec, 7:00 AM',
            link: 'https://zoom.us/j/123',
            reason: 'this number is not on WhatsApp'
        });
        const text = supportAlertText(alert);
        expect(text).toContain('Please send this link manually to the student on WhatsApp');
        expect(text).toContain('Reason: this number is not on WhatsApp.');
    });

    it('never puts a new line inside a template variable', () => {
        const alert = buildSupportAlert('919000000001', { ...ctx(), student_name: 'Asha\nRao', course: 'A  \t B' } as any, 'x');
        expect(alert.studentName).toBe('Asha Rao');
        expect(alert.course).toBe('A B - Morning 7 AM');
    });
});

describe('send context helpers', () => {
    it('formats class time in India time and keys phones by their last 10 digits', () => {
        expect(formatClassTime(new Date('2026-12-14T01:30:00.000Z'))).toBe('Mon, 14 Dec, 7:00 AM');
        expect(phoneKey('+91 90000-00001')).toBe('9000000001');
    });
});

describe('retrying messages that are not class links', () => {
    const IST = (hhmm: string, day = '2026-12-15') => new Date(`${day}T${hhmm}:00+05:30`);
    const general = (over: Record<string, any> = {}) => ({
        attempt: 1, rejected_on_send: false, failure_code: null,
        failure_reason: 'Message dropped due to TTL for the template passed',
        createdAt: IST('10:00'), status_at: IST('10:19'), ...over
    });
    const facts = (now: Date, over: Record<string, any> = {}) => ({ hasLaterSend: false, firstSentAt: IST('10:00'), now, ...over });

    it('only sends while people are awake (9 AM - 9 PM IST)', () => {
        expect(nextAwakeTime(IST('14:00')).getTime()).toBe(IST('14:00').getTime());
        expect(nextAwakeTime(IST('02:19')).getTime()).toBe(IST('09:00').getTime());
        expect(nextAwakeTime(IST('22:30')).getTime()).toBe(IST('09:00', '2026-12-16').getTime());
    });

    it('retries a dropped renewal after 5 min, then 30 min, then 2 hours', () => {
        expect(decideGeneralFailure(general(), facts(IST('10:20')))).toEqual({ action: 'wait', until: IST('10:24') });
        expect(decideGeneralFailure(general(), facts(IST('10:24')))).toEqual({ action: 'retry' });
        expect(decideGeneralFailure(general({ attempt: 2, status_at: IST('10:40') }), facts(IST('10:41')))).toEqual({ action: 'wait', until: IST('11:10') });
        expect(decideGeneralFailure(general({ attempt: 3, status_at: IST('11:30') }), facts(IST('13:30')))).toEqual({ action: 'retry' });
        expect(decideGeneralFailure(general({ attempt: 4 }), facts(IST('16:00')))).toEqual({ action: 'give_up', outcome: 'retries_used' });
    });

    it('a night-time failure waits for the morning', () => {
        const night = general({ createdAt: IST('02:00'), status_at: IST('02:19') });
        expect(decideGeneralFailure(night, facts(IST('02:30'), { firstSentAt: IST('02:00') }))).toEqual({ action: 'wait', until: IST('09:00') });
    });

    it('does not retry what a retry cannot fix, a message re-sent since, or one over a day old', () => {
        expect(decideGeneralFailure(general({ failure_code: '131026', failure_reason: '' }), facts(IST('11:00')))).toEqual({ action: 'give_up', outcome: 'not_retryable' });
        expect(decideGeneralFailure(general({ failure_code: '131049', failure_reason: '' }), facts(IST('11:00')))).toEqual({ action: 'give_up', outcome: 'not_retryable' });
        expect(decideGeneralFailure(general(), facts(IST('11:00'), { hasLaterSend: true }))).toEqual({ action: 'superseded' });
        const late = general({ attempt: 3, createdAt: IST('20:00'), status_at: IST('20:50') });
        expect(decideGeneralFailure(late, facts(IST('20:55'), { firstSentAt: IST('08:00') }))).toEqual({ action: 'give_up', outcome: 'too_late' });
    });

    it('gives the sender half an hour to re-send a refused first send itself', () => {
        const refused = general({ rejected_on_send: true, failure_code: 'network', status_at: IST('10:00') });
        expect(decideGeneralFailure(refused, facts(IST('10:10')))).toEqual({ action: 'wait', until: IST('10:30') });
    });
});

describe('istClassStart', () => {
    it('turns a class day and "HH:MM" India time into the exact moment', () => {
        // A day stored at UTC midnight and one stored at IST midnight are the same class day.
        expect(istClassStart(new Date('2026-12-20T00:00:00Z'), '19:00')?.toISOString()).toBe('2026-12-20T13:30:00.000Z');
        expect(istClassStart(new Date('2026-12-19T18:30:00Z'), '7:30')?.toISOString()).toBe('2026-12-20T02:00:00.000Z');
        expect(istClassStart(new Date('2026-12-20T00:00:00Z'), 'soon')).toBeNull();
    });
});
