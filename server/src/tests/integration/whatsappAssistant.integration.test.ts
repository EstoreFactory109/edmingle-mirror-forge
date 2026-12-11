import { describe, test, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import express, { type Express } from 'express';
import request from 'supertest';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';

/**
 * The WhatsApp student assistant end to end against a real Mongo. The model is
 * scripted (no OpenAI call) and MSG91 is stubbed: nothing is ever sent.
 *
 * Fixed clock: Wednesday 11 Nov 2026, 8:00 AM IST. Her batch has a Wednesday
 * 9:30 AM webinar class, so "next class" is 1.5 hours away.
 */

const sendText = vi.hoisted(() => vi.fn());
const sendTemplate = vi.hoisted(() => vi.fn());
vi.mock('@/services/Msg91/sendMsg91Otp.service', async () => {
    const actual = await vi.importActual<typeof import('@/services/Msg91/sendMsg91Otp.service')>(
        '@/services/Msg91/sendMsg91Otp.service',
    );
    return { ...actual, sendMsg91WaText: sendText, sendMsg91WaTemplate: sendTemplate };
});

const model = vi.hoisted(() => vi.fn());
vi.mock('@/services/Assistant/openaiChat', () => ({ callChatModel: model }));

vi.mock('@/services/WebinarLink/webinarLink.service', () => ({
    isLinkExpiryConfigured: () => true,
    mintForRecipients: async (phones: string[]) =>
        new Map(phones.map((p) => [p, { url: 'https://app.pregnancy101.in/r/tok123', token: 'tok123' }])),
}));

const ist = (date: string, time: string) => new Date(`${date}T${time}:00+05:30`);
const NOW = ist('2026-11-11', '08:00');
const PHONE = '919000000001';
const TOKEN = 'inbound-secret-xyz';
const WEBINAR = 'https://event.webinarjam.com/go/live/42';

let mongo: MongoMemoryServer;
let app: Express;
let handle: typeof import('@/services/Assistant/studentAssistant.service').handleStudentMessage;
let setAutomationEnabled: typeof import('@/services/AutomationControl/automationControl.service').setAutomationEnabled;
let env: typeof import('@/config/configurations').env;
let Conversation: any;
let studentId: mongoose.Types.ObjectId;
let batchId: mongoose.Types.ObjectId;
let enrollmentId: mongoose.Types.ObjectId;

const ok = () => ({ success: true, status: 200, message: 'sent', data: {} });
const db = () => mongoose.connection.db!;
const sentTexts = () => sendText.mock.calls.map((c: any[]) => c[1] as string);

/** A model that calls the given tool, then answers with whatever `answer` makes of the tool's result. */
const toolThenAnswer = (tool: string, args: Record<string, unknown>, answer: (result: any) => string) => {
    model.mockImplementationOnce(async () => ({
        role: 'assistant', content: null,
        tool_calls: [{ id: 'c1', type: 'function', function: { name: tool, arguments: JSON.stringify(args) } }],
    }));
    model.mockImplementationOnce(async (messages: any[]) => {
        const toolMessage = [...messages].reverse().find((m) => m.role === 'tool');
        return { role: 'assistant', content: answer(JSON.parse(toolMessage.content)) };
    });
};

beforeAll(async () => {
    process.env.MSG91_INBOUND_TOKEN = TOKEN;
    process.env.WHATSAPP_ASSISTANT_ALERT_PHONE = '919999999999';
    process.env.MSG91_WA_ASSISTANT_ALERT_TEMPLATE = 'assistant_alert';
    mongo = await MongoMemoryServer.create();
    await mongoose.connect(mongo.getUri());

    handle = (await import('@/services/Assistant/studentAssistant.service')).handleStudentMessage;
    setAutomationEnabled = (await import('@/services/AutomationControl/automationControl.service')).setAutomationEnabled;
    env = (await import('@/config/configurations')).env;
    Conversation = (await import('@/models/AuditLog/whatsappConversation.model')).default;
    await (await import('@/models/AuditLog/whatsappInbound.model')).default.init();

    const routes = (await import('@/routes/msg91/msg91Inbound.routes')).default;
    app = express();
    app.use(express.json());
    app.use('/api/msg91', routes);
}, 120000);

afterAll(async () => {
    await mongoose.disconnect();
    await mongo?.stop();
});

beforeEach(async () => {
    sendText.mockReset().mockResolvedValue(ok());
    sendTemplate.mockReset().mockResolvedValue(ok());
    model.mockReset();
    for (const c of ['profiles', 'courses', 'enrollments', 'batches', 'batchschedules', 'razorpay_subscriptions',
        'whatsapp_inbound', 'whatsapp_conversations', 'extraclasses', 'payments']) {
        await db().collection(c).deleteMany({});
    }
    await setAutomationEnabled('whatsapp_assistant', true, 'test');
    env.whatsappAssistantTestPhones.length = 0;

    studentId = new mongoose.Types.ObjectId();
    const courseId = new mongoose.Types.ObjectId();
    batchId = new mongoose.Types.ObjectId();
    enrollmentId = new mongoose.Types.ObjectId();
    await db().collection('profiles').insertOne({ _id: studentId, first_name: 'Priya', phone: `+${PHONE}`, role: 'student', email: 'p@x.invalid', pregnancy_stage: 'Pregnant', trimester: '2nd' });
    await db().collection('courses').insertOne({ _id: courseId, title: 'Prenatal Onwards', types: 'webinar' });
    await db().collection('enrollments').insertOne({ _id: enrollmentId, student_id: studentId, course_id: courseId, payment_status: 'paid', status: 'active', expire_date: ist('2027-12-01', '00:00') });
    await db().collection('batches').insertOne({
        _id: batchId, title: 'Morning 9:30', course_id: courseId, students: [studentId],
        start_date: ist('2026-10-01', '00:00'), end_date: ist('2027-10-01', '00:00'),
        recordings: [{ _id: new mongoose.Types.ObjectId(), recording_url: 'https://rec.example/tue', recording_password: 'pw1', recorded_at: ist('2026-11-10', '10:30'), expires_at: ist('2099-01-01', '00:00') }],
    });
    await db().collection('batchschedules').insertOne({ batch_id: batchId, day_of_week: 3, start_time: '09:30', end_time: '10:30', webinar_link: WEBINAR });
});

describe('answers from her own data', () => {
    test('next class: the right time, and no link — it comes by itself before class', async () => {
        await db().collection('whatsapplogs').deleteMany({});
        let seen: any = null;
        toolThenAnswer('get_next_classes', {}, (r) => { seen = r; return `Your next class is ${r.classes[0].when}.`; });
        await handle(PHONE, 'when is my next class?', NOW);

        expect(sentTexts()).toEqual(['Your next class is Wed 11 Nov, 9:30 AM.']);
        expect(seen.classes[0].join_link).toBeUndefined();
        expect(JSON.stringify(seen)).not.toContain('http');
        expect(seen.link_note).toContain('Do NOT share a link');
        // The model was told who she is and today's date, and offered the tools.
        const [messages, tools] = model.mock.calls[0];
        expect(messages[0].content).toContain('Priya');
        expect(messages[0].content).toContain('Wed 11 Nov');
        expect(tools.map((t: any) => t.function.name)).toContain('get_next_classes');
        const convo = await Conversation.findOne({ phone: PHONE }).lean();
        expect(convo.turns.map((t: any) => t.role)).toEqual(['user', 'assistant']);
        expect(convo.turns[1].tools).toEqual(['get_next_classes']);
    });

    test('the link is given only when our class-link message failed: a personal expiring link, never the raw one', async () => {
        env.msg91WaReminderTemplate = 'class_reminder';
        await db().collection('whatsapplogs').deleteMany({});
        await db().collection('whatsapplogs').insertOne({ phone: PHONE, template: 'class_reminder', success: false, error: 'failed', createdAt: ist('2026-11-11', '09:00') });
        toolThenAnswer('get_next_classes', {}, (r) => `Your next class is ${r.classes[0].when}. Join: ${r.classes[0].join_link}`);
        await handle(PHONE, 'link pls', ist('2026-11-11', '09:05'));
        expect(sentTexts()).toEqual(['Your next class is Wed 11 Nov, 9:30 AM. Join: https://app.pregnancy101.in/r/tok123']);
    });

    test('delivered, then asked again: no link, the support number instead', async () => {
        env.msg91WaReminderTemplate = 'class_reminder';
        await db().collection('whatsapplogs').deleteMany({});
        await db().collection('whatsapplogs').insertOne({ phone: PHONE, template: 'class_reminder', success: true, createdAt: ist('2026-11-11', '09:00') });
        let seen: any = null;
        toolThenAnswer('get_next_classes', {}, (r) => { seen = r; return 'ok'; });
        await handle(PHONE, 'send the link', ist('2026-11-11', '09:20'));
        expect(seen.classes[0].join_link).toBeUndefined();
        expect(seen.link_note).toContain('delivered to her on WhatsApp at Wed 11 Nov, 9 AM');
        expect(seen.link_note).toContain(env.funnelSupportPhone);
    });

    test('class about to start and no link message reached her: the link is given', async () => {
        env.msg91WaReminderTemplate = 'class_reminder';
        await db().collection('whatsapplogs').deleteMany({});
        let seen: any = null;
        toolThenAnswer('get_next_classes', {}, (r) => { seen = r; return 'ok'; });
        await handle(PHONE, 'class link?', ist('2026-11-11', '09:25'));
        expect(seen.classes[0].join_link).toBe('https://app.pregnancy101.in/r/tok123');
    });

    test('an expired student is told nothing that could carry a link', async () => {
        await db().collection('enrollments').updateOne({ _id: enrollmentId }, { $set: { expire_date: ist('2026-11-01', '00:00') } });
        let seen: any = null;
        toolThenAnswer('get_next_classes', {}, (r) => { seen = r; return 'Your course has ended. You can renew from the portal.'; });
        await handle(PHONE, 'class link?', NOW);
        expect(seen.has_access).toBe(false);
        expect(JSON.stringify(seen)).not.toContain('http');
    });

    test('a link the model made up is never sent', async () => {
        model.mockResolvedValueOnce({ role: 'assistant', content: 'Join here: https://zoom.us/j/123456' });
        await handle(PHONE, 'link pls', NOW);
        expect(sentTexts()[0]).not.toContain('zoom.us');
        expect(sentTexts()[0]).toContain('/student/dashboard');
    });

    test('recording questions are answered as scheduled pre-recorded classes', async () => {
        model.mockResolvedValueOnce({ role: 'assistant', content: 'Classes are pre-recorded videos. Please use the latest class video link sent on WhatsApp.' });
        await handle(PHONE, 'kal ki recording bhejo', NOW);
        const [messages, tools] = model.mock.calls[0];
        expect(tools.map((t: any) => t.function.name)).not.toContain('get_recordings');
        expect(messages[0].content).toContain('Classes are pre-recorded videos released on a schedule');
        expect(sentTexts()[0]).toContain('pre-recorded videos');
    });

    test('wrong live-only model answers are replaced', async () => {
        model.mockResolvedValueOnce({ role: 'assistant', content: 'Classes are live only. There are no recordings.' });
        await handle(PHONE, 'recording hai?', NOW);
        expect(sentTexts()[0]).not.toContain('live only');
        expect(sentTexts()[0]).toContain('/student/dashboard');
    });

    test('a model failure gets a polite fallback, not silence', async () => {
        model.mockRejectedValueOnce(new Error('timeout'));
        await handle(PHONE, 'schedule?', NOW);
        expect(sentTexts()[0]).toContain('/student/dashboard');
    });
});

describe('safety and handover', () => {
    test('a medical message never reaches the model: fixed reply, team alerted, bot silent after', async () => {
        await handle(PHONE, 'I have some bleeding since morning', NOW);
        expect(model).not.toHaveBeenCalled();
        expect(sentTexts()[0]).toContain('108');
        expect(sendTemplate).toHaveBeenCalledWith('919999999999', 'assistant_alert', expect.objectContaining({
            bodyValues: [expect.stringContaining('Priya'), expect.stringContaining('bleeding')],
        }));

        sendText.mockClear();
        await handle(PHONE, 'hello?', new Date(NOW.getTime() + 60 * 60 * 1000));
        expect(sendText).not.toHaveBeenCalled();
        const convo = await Conversation.findOne({ phone: PHONE }).lean();
        expect(convo.turns.at(-1)).toMatchObject({ role: 'user', text: 'hello?' });

        // 12 hours later the assistant answers again.
        model.mockResolvedValueOnce({ role: 'assistant', content: 'Hi Priya!' });
        await handle(PHONE, 'hi', new Date(NOW.getTime() + 13 * 60 * 60 * 1000));
        expect(sentTexts()).toEqual(['Hi Priya!']);
    });

    test('the model can hand over too (e.g. she wants to cancel)', async () => {
        toolThenAnswer('handover_to_team', { reason: 'wants to cancel her plan' }, () => 'I have told our team, they will reply here soon.');
        await handle(PHONE, 'I want to cancel my subscription', NOW);
        expect(sendTemplate).toHaveBeenCalledWith('919999999999', 'assistant_alert', expect.objectContaining({
            bodyValues: [expect.any(String), 'wants to cancel her plan'],
        }));
        expect((await Conversation.findOne({ phone: PHONE }).lean()).needs_human_until).toBeTruthy();
    });

    test('an unknown number gets the join link, and no model call', async () => {
        await handle('919888888888', 'hi, what is this?', NOW);
        expect(model).not.toHaveBeenCalled();
        expect(sentTexts()[0]).toContain('/f/');
    });

    test('a voice note or photo (no text) gets "please type"', async () => {
        await handle(PHONE, '', NOW);
        expect(sentTexts()[0]).toMatch(/type your question/);
    });
});

describe('changing her due date needs a YES', () => {
    const propose = () => toolThenAnswer('propose_pregnancy_update', { due_date: '2027-03-14' },
        (r) => `Change your ${r.change}? Reply YES to confirm.`);

    test('YES within 10 minutes saves it', async () => {
        propose();
        await handle(PHONE, 'my due date is 14 march', NOW);
        expect(sentTexts()[0]).toBe('Change your due date to 14 March? Reply YES to confirm.');
        expect((await db().collection('profiles').findOne({ _id: studentId }))!.due_date).toBeUndefined();

        await handle(PHONE, 'haan', new Date(NOW.getTime() + 5 * 60 * 1000));
        const profile = await db().collection('profiles').findOne({ _id: studentId });
        expect(profile!.due_date.toISOString()).toBe(ist('2027-03-14', '00:00').toISOString());
        expect(profile!.current_pregnancy_week).toBe(22);
        expect(sentTexts()[1]).toContain('14 March');
    });

    test('anything but YES, or a YES too late, changes nothing', async () => {
        propose();
        await handle(PHONE, 'my due date is 14 march', NOW);
        model.mockResolvedValueOnce({ role: 'assistant', content: 'Okay, no change.' });
        await handle(PHONE, 'no wait', new Date(NOW.getTime() + 60 * 1000));
        expect((await db().collection('profiles').findOne({ _id: studentId }))!.due_date).toBeUndefined();

        propose();
        await handle(PHONE, 'my due date is 14 march', NOW);
        model.mockResolvedValueOnce({ role: 'assistant', content: 'Yes to what?' });
        await handle(PHONE, 'yes', new Date(NOW.getTime() + 11 * 60 * 1000));
        expect((await db().collection('profiles').findOne({ _id: studentId }))!.due_date).toBeUndefined();
    });

    test('an impossible date is refused before she is even asked', async () => {
        let seen: any = null;
        toolThenAnswer('propose_pregnancy_update', { due_date: '2031-01-01' }, (r) => { seen = r; return 'That date looks wrong.'; });
        await handle(PHONE, 'due 2031', NOW);
        expect(seen.ok).toBe(false);
        expect((await Conversation.findOne({ phone: PHONE }).lean()).pending_update).toBeNull();
    });
});

describe('switches and limits', () => {
    test('switched off: no reply, no model call', async () => {
        await setAutomationEnabled('whatsapp_assistant', false, 'test');
        await handle(PHONE, 'next class?', NOW);
        expect(sendText).not.toHaveBeenCalled();
        expect(model).not.toHaveBeenCalled();
    });

    test('off by default until someone switches it on', async () => {
        const { AUTOMATION_DEFS } = await import('@/services/AutomationControl/automationControl.service');
        expect(AUTOMATION_DEFS.find((d) => d.key === 'whatsapp_assistant')!.defaultEnabled).toBe(false);
    });

    test('while testing, only the test numbers get answers', async () => {
        env.whatsappAssistantTestPhones.push('9111111111');
        await handle(PHONE, 'next class?', NOW);
        expect(sendText).not.toHaveBeenCalled();
    });

    test('over 20 messages an hour: one notice, then silence', async () => {
        const rows = Array.from({ length: 21 }, (_, i) => ({ phone: PHONE, text: `m${i}`, action: 'none', createdAt: new Date(NOW.getTime() - i * 1000) }));
        await db().collection('whatsapp_inbound').insertMany(rows);
        await handle(PHONE, 'm21', NOW);
        expect(sentTexts()[0]).toMatch(/pause/);
        await db().collection('whatsapp_inbound').insertOne({ phone: PHONE, text: 'm22', action: 'none', createdAt: NOW });
        sendText.mockClear();
        await handle(PHONE, 'm22', NOW);
        expect(sendText).not.toHaveBeenCalled();
        expect(model).not.toHaveBeenCalled();
    });
});

describe('through the MSG91 webhook', () => {
    const post = (body: unknown, token = TOKEN) => request(app).post(`/api/msg91/inbound?token=${token}`).send(body as any);
    const waitForReply = () => vi.waitFor(() => expect(sendText).toHaveBeenCalled(), { timeout: 5000 });

    test('no token, no answer', async () => {
        expect((await post({ customerNumber: PHONE, text: 'hi' }, 'nope')).status).toBe(403);
        expect(model).not.toHaveBeenCalled();
    });

    test('a message delivered twice is answered once', async () => {
        model.mockResolvedValue({ role: 'assistant', content: 'Hello!' });
        const body = { customerNumber: PHONE, text: 'hello', messageId: 'wamid.ABC' };
        expect((await post(body)).status).toBe(200);
        await waitForReply();
        expect((await post(body)).status).toBe(200);
        await new Promise((r) => setTimeout(r, 200));
        expect(sendText).toHaveBeenCalledTimes(1);
    });

    test('STOP is still only an opt-out, not a question for the assistant', async () => {
        await post({ customerNumber: PHONE, text: 'STOP' });
        await new Promise((r) => setTimeout(r, 200));
        expect(model).not.toHaveBeenCalled();
        expect((await db().collection('profiles').findOne({ _id: studentId }))!.whatsapp_marketing_opt_out_at).toBeTruthy();
    });
});

describe('problems with her classes', () => {
    let seen: any;
    const diagnose = () => {
        seen = null;
        toolThenAnswer('check_class_problem', {}, (r) => { seen = r; return 'Here is what I found.'; });
    };
    const logSend = (template: string, success: boolean, at: Date) =>
        db().collection('whatsapplogs').insertOne({ phone: PHONE, template, success, error: success ? null : 'failed', createdAt: at });

    beforeEach(async () => {
        await db().collection('whatsapplogs').deleteMany({});
        env.msg91WaReminderTemplate = 'class_reminder';
    });

    test("asked before today's link is due: not sent yet, comes at 9 AM; yesterday's is only for an earlier class", async () => {
        await logSend('class_reminder', true, ist('2026-11-10', '09:00'));
        diagnose();
        // 8:00 AM, class at 9:30 AM: the link goes at 9:00.
        await handle(PHONE, "I didn't get today's class link", NOW);
        expect(seen.next_class).toEqual({ when: 'Wed 11 Nov, 9:30 AM', link_status: 'not_due' });
        const findings = seen.findings.join(' ');
        expect(findings).toContain('has not been sent yet because it is not due');
        expect(findings).toContain('at about Wed 11 Nov, 9 AM (30 minutes before)');
        expect(findings).toContain('Only if she means an EARLIER class: the last class-link message before this one was delivered at Tue 10 Nov, 9 AM');
        expect(sentTexts()[0]).not.toContain('/r/');
    });

    test("today's link was delivered but she says she didn't get it: no link, contact support", async () => {
        await logSend('class_reminder', true, ist('2026-11-11', '09:00'));
        await logSend('some_marketing', false, ist('2026-11-11', '09:02'));
        diagnose();
        await handle(PHONE, "I didn't get my class link", ist('2026-11-11', '09:10'));
        expect(seen.courses).toEqual([{ course: 'Prenatal Onwards', status: 'active until 1 December' }]);
        expect(seen.class_link_messages).toEqual([{ sent_at: 'Wed 11 Nov, 9 AM', delivered_to_whatsapp: true }]);
        expect(seen.next_class.link_status).toBe('delivered');
        expect(seen.findings.join(' ')).toContain('was delivered to her on WhatsApp at Wed 11 Nov, 9 AM');
        expect(seen.findings.join(' ')).toContain(env.funnelSupportPhone);
        expect(seen.how_links_work.join(' ')).toContain('stops working 72 hours after it is sent');
        expect(sentTexts()[0]).not.toContain('/r/');
    });

    test('our reminder failed: give the link and hand over', async () => {
        await logSend('class_reminder', false, ist('2026-11-11', '09:00'));
        diagnose();
        await handle(PHONE, 'link nahi aaya', ist('2026-11-11', '09:05'));
        expect(seen.next_class.link_status).toBe('failed');
        expect(seen.findings.join(' ')).toContain('failed at Wed 11 Nov, 9 AM');
        expect(seen.findings.join(' ')).toContain('hand over');
    });

    test('class about to start and no message went: the link is due, so it is given', async () => {
        diagnose();
        await handle(PHONE, 'class link nahi aaya', ist('2026-11-11', '09:15'));
        expect(seen.next_class.link_status).toBe('missing');
    });

    test('the link is being sent right now (between 30 and 20 minutes before): check the chat in a few minutes', async () => {
        diagnose();
        await handle(PHONE, 'link?', ist('2026-11-11', '09:02'));
        expect(seen.next_class.link_status).toBe('sending');
        expect(seen.findings.join(' ')).toContain('check this chat in a few minutes');
    });

    test('course ended: says which and when, and no link', async () => {
        await db().collection('enrollments').updateOne({ _id: enrollmentId }, { $set: { expire_date: ist('2026-11-01', '00:00') } });
        diagnose();
        await handle(PHONE, 'my link has expired', NOW);
        expect(seen.courses).toEqual([{ course: 'Prenatal Onwards', status: 'ended on 1 November' }]);
        expect(seen.findings.join(' ')).toContain('no active course');
        expect(JSON.stringify(seen)).not.toContain('webinarjam');
    });

    test('paid but not in a running batch: hand over so the team adds her', async () => {
        await db().collection('batches').updateOne({ _id: batchId }, { $set: { students: [] } });
        diagnose();
        await handle(PHONE, 'I cannot join the class', NOW);
        expect(seen.findings.join(' ')).toContain('not in a running batch for "Prenatal Onwards"');
    });

    test('the model is told how to handle problems, and uses the stronger model', async () => {
        model.mockResolvedValueOnce({ role: 'assistant', content: 'ok' });
        await handle(PHONE, 'class video is not playing', NOW);
        const [messages, tools, , modelName] = model.mock.calls[0];
        expect(messages[0].content).toContain('NEVER send a class join link unless a tool result includes one');
        expect(messages[0].content).toContain('never ask whether it is live or recorded');
        expect(messages[0].content).toContain('Classes are pre-recorded videos released on a schedule');
        expect(messages[0].content).toContain('never ask the same question twice');
        expect(tools.map((t: any) => t.function.name)).toContain('check_join_problem');
        expect(messages[0].content).toContain(env.funnelSupportPhone);
        expect(tools.map((t: any) => t.function.name)).toContain('check_class_problem');
        expect(modelName).toBe(env.whatsappStudentAssistantModel);
    });

    test('a handover always gives her the support number', async () => {
        toolThenAnswer('handover_to_team', { reason: 'recording will not play after trying Chrome' }, () => 'I have told our team.');
        await handle(PHONE, 'still not working', NOW);
        expect(sentTexts()[0]).toBe(`I have told our team.\n\nPlease call or WhatsApp our team on *${env.funnelSupportPhone}* 📞`);
    });

    test('with no team alert set up, a handover does not silence her chat', async () => {
        const [phone, template] = [env.whatsappAssistantAlertPhone, env.msg91WaAssistantAlertTemplate];
        env.whatsappAssistantAlertPhone = undefined;
        try {
            toolThenAnswer('handover_to_team', { reason: 'wants a person' }, () => 'I have told our team.');
            await handle(PHONE, 'talk to a person', NOW);
            expect(sendTemplate).not.toHaveBeenCalled();
            expect((await Conversation.findOne({ phone: PHONE }).lean()).needs_human_until ?? null).toBeNull();
            model.mockResolvedValueOnce({ role: 'assistant', content: 'Hi again!' });
            await handle(PHONE, 'hello?', NOW);
            expect(sentTexts().slice(-1)[0]).toBe('Hi again!');
        } finally {
            env.whatsappAssistantAlertPhone = phone;
            env.msg91WaAssistantAlertTemplate = template;
        }
    });

    test('when it cannot help, the support number', async () => {
        model.mockRejectedValueOnce(new Error('timeout'));
        await handle(PHONE, 'class not opening', NOW);
        expect(sentTexts()[0]).toContain(`Please call or WhatsApp our team on *${env.funnelSupportPhone}*`);
    });
});

describe('she cannot watch her scheduled pre-recorded class', () => {
    let seen: any;
    const joinCheck = () => {
        seen = null;
        toolThenAnswer('check_join_problem', {}, (r) => { seen = r; return 'Here are the steps.'; });
    };
    const addLink = (createdAt: Date, expiresAt: Date, clicks = 0) => db().collection('shortlinks').insertOne({
        token: `t${createdAt.getTime()}`, phone: PHONE, original_url: WEBINAR, click_count: clicks, expires_at: expiresAt, createdAt,
    });

    beforeEach(async () => {
        await db().collection('shortlinks').deleteMany({});
        await db().collection('whatsapplogs').deleteMany({});
        env.msg91WaReminderTemplate = 'class_reminder';
    });

    test('too early: the class has not started, so it is not starting — nothing is wrong', async () => {
        joinCheck();
        await handle(PHONE, 'my class is not starting after clicking on the link', NOW);
        expect(seen.findings[0]).toContain('Her next class video is scheduled for Wed 11 Nov, 9:30 AM and is not available yet (about 2 hour(s) to go)');
        expect(seen.steps_to_give.join(' ')).toContain('enter your name and email');
        expect(seen.if_still_not_working).toContain(env.funnelSupportPhone);
        expect(JSON.stringify(seen)).toContain('pre-recorded class video');
        expect(sentTexts()[0]).not.toContain('/r/');
    });

    test('an old link: her newest link has expired', async () => {
        await addLink(ist('2026-11-07', '09:00'), ist('2026-11-10', '09:00'), 2);
        joinCheck();
        await handle(PHONE, 'link not opening', ist('2026-11-11', '09:40'));
        expect(seen.findings[0]).toContain('scheduled class video started at Wed 11 Nov, 9:30 AM and should be available now');
        expect(seen.latest_personal_link).toMatchObject({ expired: true, times_opened: 2 });
        expect(seen.findings.join(' ')).toContain('Her newest personal link expired at Tue 10 Nov, 9 AM');
    });

    test('a working link she has opened: steps and the support number, no new link', async () => {
        await addLink(ist('2026-11-11', '09:00'), ist('2026-11-14', '09:00'), 3);
        await db().collection('whatsapplogs').insertOne({ phone: PHONE, template: 'class_reminder', success: true, createdAt: ist('2026-11-11', '09:00') });
        joinCheck();
        await handle(PHONE, 'class is not playing', ist('2026-11-11', '09:40'));
        expect(seen.latest_personal_link).toMatchObject({ expired: false, times_opened: 3, works_until: 'Sat 14 Nov, 9 AM' });
        expect(seen.findings.join(' ')).not.toContain('get_next_classes');
    });

    test('class live and our class-link message failed: she is given the link', async () => {
        await db().collection('whatsapplogs').insertOne({ phone: PHONE, template: 'class_reminder', success: false, error: 'x', createdAt: ist('2026-11-11', '09:00') });
        joinCheck();
        await handle(PHONE, "can't join class", ist('2026-11-11', '09:35'));
        expect(seen.findings.join(' ')).toContain('Give her the link with get_next_classes');
    });
});
