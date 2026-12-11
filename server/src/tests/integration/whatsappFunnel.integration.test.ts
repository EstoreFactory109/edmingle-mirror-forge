import { describe, test, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import express, { type Express } from 'express';
import request from 'supertest';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';

/**
 * The funnel on WhatsApp end to end against a real Mongo: quiz → account and
 * lead → language → batch → plan → Razorpay link → paid (through the real
 * subscription handler) → address.
 *
 * Razorpay, MSG91 and the model are all stubbed: no payment link is created,
 * no WhatsApp is sent, no OpenAI call is made.
 */

const sendText = vi.hoisted(() => vi.fn());
const sendTemplate = vi.hoisted(() => vi.fn());
const sendInteractive = vi.hoisted(() => vi.fn());
vi.mock('@/services/Msg91/sendMsg91Otp.service', async () => {
    const actual = await vi.importActual<typeof import('@/services/Msg91/sendMsg91Otp.service')>(
        '@/services/Msg91/sendMsg91Otp.service',
    );
    return { ...actual, sendMsg91WaText: sendText, sendMsg91WaTemplate: sendTemplate, sendMsg91WaInteractive: sendInteractive };
});

const model = vi.hoisted(() => vi.fn());
vi.mock('@/services/Assistant/openaiChat', () => ({ callChatModel: model }));

const rzp = vi.hoisted(() => ({ plansCreate: vi.fn(), subsCreate: vi.fn() }));
vi.mock('razorpay', () => ({
    default: class {
        plans = { create: rzp.plansCreate };
        subscriptions = { create: rzp.subsCreate, fetch: vi.fn() };
        constructor(_config: unknown) {}
    },
}));

const PHONE = '919000000002';
const TOKEN = 'inbound-secret-funnel';

let mongo: MongoMemoryServer;
let app: Express;
let handle: typeof import('@/services/WhatsappFunnel/whatsappFunnel.service').handleFunnelMessage;
let setAutomationEnabled: typeof import('@/services/AutomationControl/automationControl.service').setAutomationEnabled;
let env: typeof import('@/config/configurations').env;
let Session: any;
let Subscription: any;
let SubsRepo: any;

let courseEn: mongoose.Types.ObjectId;
let courseHi: mongoose.Types.ObjectId;
let coursePre: mongoose.Types.ObjectId;
let batchHiEvening: mongoose.Types.ObjectId;
let funnelId: mongoose.Types.ObjectId;

const ok = () => ({ success: true, status: 200, message: 'sent', data: {} });
const db = () => mongoose.connection.db!;
const sentTexts = () => sendText.mock.calls.map((c: any[]) => c[1] as string);
const lastText = () => sentTexts().slice(-1)[0] ?? '';
const say = (text: string, phone = PHONE) => handle(phone, text);
const session = (phone = PHONE) => Session.findOne({ phone }).lean();

const batchOptions = (morning: mongoose.Types.ObjectId, evening: mongoose.Types.ObjectId) => [
    { id: 'b_0930', label: '9:30 AM', start_time: '09:30', batch_id: morning },
    { id: 'b_1930', label: '7:30 PM', start_time: '19:30', batch_id: evening },
];

/** Walks a new lead through the quiz to the plan (Hindi, 7:30 PM). */
async function toPlan() {
    await say('Hi');
    await say('1');
    await say('Priya Sharma');
    await say('22 weeks');
    await say('1');
    await say('Yes, some restrictions');
    await say('2');
    await say('7:30 pm');
}

beforeAll(async () => {
    process.env.MSG91_INBOUND_TOKEN = TOKEN;
    mongo = await MongoMemoryServer.create();
    await mongoose.connect(mongo.getUri());

    handle = (await import('@/services/WhatsappFunnel/whatsappFunnel.service')).handleFunnelMessage;
    setAutomationEnabled = (await import('@/services/AutomationControl/automationControl.service')).setAutomationEnabled;
    env = (await import('@/config/configurations')).env;
    // The model is stubbed; a key only lets the fallback reader run.
    (env as any).openaiApiKey = 'test-key';
    Session = (await import('@/models/AuditLog/whatsappFunnelSession.model')).default;
    Subscription = (await import('@/models/Payments/subscription.model')).default;
    SubsRepo = (await import('@/repository/Payments/subscriptions.repository')).default;
    await (await import('@/models/AuditLog/whatsappInbound.model')).default.init();
    await (await import('@/models/Profile/profile.model')).default.init();
    await Subscription.init();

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
    // Buttons refused by default, so most tests read the numbered text fallback.
    sendInteractive.mockReset().mockResolvedValue({ success: false, status: 500, message: 'refused', data: null });
    model.mockReset().mockResolvedValue({ role: 'assistant', content: '{"option": null, "type": "not_a_question"}' });
    rzp.plansCreate.mockReset().mockResolvedValue({ id: 'plan_test_1' });
    let n = 0;
    rzp.subsCreate.mockReset().mockImplementation(async (body: any) => {
        n += 1;
        return { id: `sub_TEST${n}`, status: 'created', short_url: `https://rzp.io/i/link${n}`, total_count: body.total_count, remaining_count: body.total_count, notes: body.notes };
    });
    for (const c of ['profiles', 'courses', 'enrollments', 'batches', 'funnels', 'funnelleads', 'razorpay_subscriptions',
        'razorpay_plans', 'whatsapp_inbound', 'whatsapp_funnel_sessions', 'whatsapp_conversations', 'payments']) {
        await db().collection(c).deleteMany({});
    }
    await setAutomationEnabled('whatsapp_funnel', true, 'test');
    await setAutomationEnabled('whatsapp_assistant', false, 'test');
    env.whatsappAssistantTestPhones.length = 0;

    courseEn = new mongoose.Types.ObjectId();
    courseHi = new mongoose.Types.ObjectId();
    coursePre = new mongoose.Types.ObjectId();
    const [enAm, enPm, hiAm] = [0, 1, 2].map(() => new mongoose.Types.ObjectId());
    batchHiEvening = new mongoose.Types.ObjectId();
    funnelId = new mongoose.Types.ObjectId();

    await db().collection('courses').insertMany([
        { _id: courseEn, title: 'P101 Prenatal Onwards Care - English', types: 'webinar' },
        { _id: courseHi, title: 'P101 Prenatal Onwards Care - Hindi', types: 'webinar' },
        { _id: coursePre, title: 'P101 Preconception Onwards Care - English', types: 'webinar' },
    ]);
    const start = new Date(Date.now() - 30 * 864e5);
    const end = new Date(Date.now() + 300 * 864e5);
    await db().collection('batches').insertMany([
        { _id: enAm, title: 'EN 9:30', course_id: courseEn, students: [], start_date: start, end_date: end },
        { _id: enPm, title: 'EN 7:30', course_id: courseEn, students: [], start_date: start, end_date: end },
        { _id: hiAm, title: 'HI 9:30', course_id: courseHi, students: [], start_date: start, end_date: end },
        { _id: batchHiEvening, title: 'HI 7:30', course_id: courseHi, students: [], start_date: start, end_date: end },
    ]);
    const quiz = {
        questions: [
            { id: 'week', kind: 'name_date', title: "Let's start with the basics", options: [], required: true },
            { id: 'first_baby', kind: 'choice', title: 'Is this your first baby?', required: true,
                options: [{ id: 'first', label: 'First baby' }, { id: 'second_plus', label: 'Second or more' }] },
            { id: 'restriction', kind: 'choice', title: 'Has your doctor restricted exercise?', required: true,
                options: [{ id: 'none', label: 'No restrictions' }, { id: 'some', label: 'Yes, some restrictions' }, { id: 'unsure', label: 'Not sure' }] },
            { id: 'contact', kind: 'contact', title: "What's your WhatsApp number?", options: [], required: true },
        ],
    };
    const offer = {
        currency: 'INR', first_period_amount: 9900, first_period_days: 7, first_period_label: 'for 7 days',
        recurring_amount: 100000, recurring_interval: 'monthly', mandate_max_amount: 150000, total_count: 120,
        auth_window_minutes: 30, plan_code: 'p101_week1',
        consent_text: 'I approve a UPI Autopay mandate of up to {{mandate_max}} a month, starting {{start_date}}.',
    };
    const thanks = { address_heading: 'Where should the book go?', address_note: 'The printed prenatal guide is couriered within four working days.' };
    await db().collection('funnels').insertMany([
        {
            _id: funnelId, slug: 'prenatal-onwards-care', name: 'P101 Prenatal Onwards Care', share_token: 'share-a', status: 'published', published_at: new Date('2026-10-29'), template: 'p101_week1_v1', course_id: courseEn,
            branding: { org_name: "Rita's Pregnancy 101" }, offer,
            content: { quiz, batch_options: batchOptions(enAm, enPm), thanks },
            language_options: [
                { id: 'english', label: 'English', course_id: courseEn, batch_options: batchOptions(enAm, enPm) },
                { id: 'hindi', label: 'Hindi', course_id: courseHi, batch_options: batchOptions(hiAm, batchHiEvening) },
            ],
        },
        {
            _id: new mongoose.Types.ObjectId(), slug: 'preconception', name: 'P101 Preconception Onwards Care - English', share_token: 'share-b', status: 'published', published_at: new Date('2026-09-30'), template: 'p101_week1_v1', course_id: coursePre,
            branding: { org_name: "Rita's Pregnancy 101" }, offer: { ...offer, recurring_amount: 120000 },
            content: {
                quiz: { show_due_date: false, questions: [quiz.questions[0], { id: 'trying', kind: 'choice', title: 'How long have you been trying?', required: true, options: [{ id: 'o1', label: 'Just planning' }, { id: 'o2', label: 'Less than 6 months' }] }, quiz.questions[3]] },
                batch_options: batchOptions(enAm, enPm), thanks,
            },
            language_options: [],
        },
        {
            // Offered already by the combined funnel's Hindi choice: never listed in the menu.
            _id: new mongoose.Types.ObjectId(), slug: 'prenatal-onwards-care-hindi', name: 'P101 Prenatal Onwards Care - Hindi', share_token: 'share-c',
            status: 'published', published_at: new Date('2026-11-01'), template: 'p101_week1_v1', course_id: courseHi,
            branding: { org_name: "Rita's Pregnancy 101" }, offer, content: { quiz, batch_options: batchOptions(hiAm, batchHiEvening), thanks }, language_options: [],
        },
    ]);
});

describe('a new lead buys on WhatsApp', () => {
    test('quiz, account and lead, language, batch, plan, payment link, paid, address', async () => {
        expect(await say('Hi')).toBe(true);
        expect(lastText()).toContain("Welcome to Rita's Pregnancy 101");
        expect(lastText()).toContain('Please help us understand where you are 👇\n\n*1.* Prenatal Onwards Care\n*2.* Preconception Onwards Care\n\n👉 Just reply with the number');
        expect(lastText()).not.toContain('Hindi');
        expect((await session()).step).toBe('program');

        await say('1');
        expect(lastText()).toContain('Prenatal Onwards Care ✅');
        expect(lastText()).toContain('₹99');
        expect(lastText()).toContain('What is your name?');
        expect(lastText()).not.toMatch(/RESTART|\(\d of \d\)/);

        await say('Priya Sharma');
        expect(lastText()).toContain('When is your baby due?');

        await say('22 weeks');
        expect(lastText()).toContain('*22 weeks* pregnant');
        expect(lastText()).toContain('Is this your first baby?\n\n*1.* First baby\n*2.* Second or more\n\n👉 Just reply with the number');

        await say('1');
        expect(lastText()).toContain('Has your doctor restricted exercise?');

        // Nothing is created until the quiz is finished.
        expect(await db().collection('profiles').countDocuments()).toBe(0);
        await say('Yes, some restrictions');

        // The account and the lead, exactly as the website records them.
        const profile: any = await db().collection('profiles').findOne({});
        expect(profile).toMatchObject({
            first_name: 'Priya', last_name: 'Sharma', phone: PHONE, role: 'student', signup_source: 'funnel',
            verified: false, pregnancy_stage: 'Pregnant', trimester: '2nd', current_pregnancy_week: 22,
            medical_conditions: 'Doctor has restricted exercise (from intake quiz)',
        });
        const lead: any = await db().collection('funnelleads').findOne({});
        expect(lead).toMatchObject({
            funnel_slug: 'prenatal-onwards-care', week: 22, first_baby: true, exercise_restricted: 'yes', is_new_account: true,
            utm: expect.objectContaining({ source: 'whatsapp', medium: 'chat' }),
        });
        expect(lastText()).toContain('Which language do you want your classes in? 🗣️\n\n*1.* English\n*2.* Hindi');

        await say('2');
        expect(lastText()).toContain('Hindi ✅');
        expect(lastText()).toContain('*1.* 9:30 AM\n*2.* 7:30 PM');

        await say('7:30 pm');
        const plan = lastText();
        expect(plan).toContain('Language: Hindi');
        expect(plan).toContain('Class time: 7:30 PM');
        expect(plan).toContain('Today: just *₹99* for 7 days');
        expect(plan).toContain('₹1,000 per month');
        expect(plan).toContain('up to ₹1,500 a month');
        expect(plan).toContain('Your plan is ready, Priya! 🎉');
        expect(plan).toContain('Reply *YES*');
        expect(rzp.subsCreate).not.toHaveBeenCalled();

        await say('yes');
        expect(rzp.subsCreate).toHaveBeenCalledTimes(1);
        const body = rzp.subsCreate.mock.calls[0][0];
        expect(body.addons[0].item.amount).toBe(9900);
        expect(body.notes).toMatchObject({ kind: 'funnel_subscription', course_id: String(courseHi), batch_id: String(batchHiEvening) });
        expect(lastText()).toContain('https://rzp.io/i/link1');
        expect(lastText()).toContain('works for 30 minutes');
        expect((await session()).step).toBe('awaiting_payment');

        // Before paying, any message gets the open link back.
        await say('done?');
        expect(lastText()).toContain('payment link again');

        // Razorpay approves: the real handler runs, and she is told here.
        const sub = await Subscription.findOne({ razorpay_subscription_id: 'sub_TEST1' });
        await new SubsRepo().handleAuthenticated(sub, { payload: { subscription: { entity: { id: 'sub_TEST1', status: 'authenticated', paid_count: 0 } } } }, 'evt_1');
        await vi.waitFor(() => expect(sentTexts().some((t) => t.includes('Payment done'))).toBe(true));
        const paid = lastText();
        expect(paid).toContain('Payment done ✅');
        expect(paid).toContain('Your class time: 7:30 PM');
        expect(paid).toContain('Where should the book go?');
        expect(await db().collection('enrollments').countDocuments({ student_id: profile._id, course_id: courseHi, status: 'active' })).toBe(1);
        expect((await db().collection('batches').findOne({ _id: batchHiEvening }))!.students.map(String)).toContain(String(profile._id));
        // Buying from this number proves it, as the website's OTP does.
        expect((await db().collection('profiles').findOne({ _id: profile._id }))!.verified).toBe(true);

        await say('Flat 302, Shanti Nagar, Baner Road, Pune 411045');
        expect(lastText()).toContain('Address saved');
        const saved: any = await db().collection('profiles').findOne({ _id: profile._id });
        expect(saved.address).toBe('Flat 302, Shanti Nagar, Baner Road, Pune');
        expect(saved.pincode).toBe('411045');
        expect((await session()).step).toBe('done');

        // Now a student: the funnel lets go, so the assistant can answer.
        sendText.mockClear();
        expect(await say('when is my class?')).toBe(false);
        expect(sendText).not.toHaveBeenCalled();
    });

    test('the paid notice goes once, however many times approval is reported', async () => {
        await toPlan();
        await say('YES');
        const sub = await Subscription.findOne({});
        const { notifyWhatsappFunnelPaid } = await import('@/services/WhatsappFunnel/whatsappFunnel.service');
        await db().collection('razorpay_subscriptions').updateOne({ _id: sub._id }, { $set: { state: 'authenticated' } });
        await Promise.all([notifyWhatsappFunnelPaid(String(sub._id)), notifyWhatsappFunnelPaid(String(sub._id)), say('paid')]);
        expect(sentTexts().filter((t) => t.includes('Payment done'))).toHaveLength(1);
        expect((await session()).step).toBe('address');
    });

    test('an existing account buys on its own profile, and is greeted by name', async () => {
        const id = new mongoose.Types.ObjectId();
        await db().collection('profiles').insertOne({ _id: id, first_name: 'Meera', phone: `+${PHONE}`, role: 'student', email: 'm@x.invalid', verified: true });
        await say('Hello');
        await say('1');
        expect(lastText()).toContain('Hi Meera! 👋');
        expect(lastText()).toContain('When is your baby due?');
        await say('14/03/2027');
        await say('2');
        await say('3');
        expect(await db().collection('profiles').countDocuments()).toBe(1);
        expect(await db().collection('funnelleads').findOne({})).toMatchObject({ profile_id: id, is_new_account: false });
        expect((await session()).step).toBe('language');
    });
});

describe('who the funnel answers', () => {
    test('a current student goes to the assistant, not the funnel', async () => {
        const id = new mongoose.Types.ObjectId();
        await db().collection('profiles').insertOne({ _id: id, first_name: 'Asha', phone: PHONE, role: 'student', email: 'a@x.invalid' });
        await db().collection('enrollments').insertOne({ student_id: id, course_id: courseEn, payment_status: 'paid', status: 'active', expire_date: new Date(Date.now() + 10 * 864e5) });
        expect(await say('Hi')).toBe(false);
        expect(sendText).not.toHaveBeenCalled();
    });

    test('a student whose access has ended can buy again', async () => {
        const id = new mongoose.Types.ObjectId();
        await db().collection('profiles').insertOne({ _id: id, first_name: 'Asha', phone: PHONE, role: 'student', email: 'a@x.invalid' });
        await db().collection('enrollments').insertOne({ student_id: id, course_id: courseEn, payment_status: 'paid', status: 'active', expire_date: new Date(Date.now() - 864e5) });
        expect(await say('Hi')).toBe(true);
        expect(lastText()).toContain('Please help us understand where you are');
        await say('1');
        expect(lastText()).toContain('Hi Asha!');
    });

    test('switched off: nothing', async () => {
        await setAutomationEnabled('whatsapp_funnel', false, 'test');
        expect(await say('Hi')).toBe(false);
        expect(sendText).not.toHaveBeenCalled();
    });

    test('while testing, only the test numbers', async () => {
        env.whatsappAssistantTestPhones.push('9111111111');
        expect(await say('Hi')).toBe(false);
        expect(await say('Hi', '919111111111')).toBe(true);
    });

    test('"trying to conceive" starts the preconception funnel, which has no due-date question', async () => {
        await say('Hi, we are trying to conceive');
        expect((await session()).funnel_slug).toBe('preconception');
        expect(lastText()).toContain('What is your name?');
        await say('Anjali');
        expect(lastText()).toContain('How long have you been trying?');
        await say('2');
        expect(lastText()).not.toContain('language');
        expect(lastText()).toContain('What time is best for your class?');
        const profile: any = await db().collection('profiles').findOne({});
        expect(profile.pregnancy_stage).toBeUndefined();
        expect(profile.due_date).toBeUndefined();
    });

    test('the program can be picked by its number, its words, or what she says about herself', async () => {
        await say('Hi');
        await say('preconception');
        expect((await session()).funnel_slug).toBe('preconception');

        await say('start again');
        model.mockResolvedValueOnce({ role: 'assistant', content: '{"option": 1}' });
        await say('I am 5 months pregnant');
        expect((await session()).funnel_slug).toBe('prenatal-onwards-care');

        await say('start again');
        await say('hello');
        expect(lastText()).toContain('Welcome back!');
        await say('7');
        expect(lastText()).toContain("Sorry, I didn't understand");
        expect((await session()).step).toBe('program');
    });

    test("the admin's WhatsApp menu name is what she sees", async () => {
        await db().collection('funnels').updateOne({ slug: 'preconception' }, { $set: { whatsapp_label: 'Planning a baby (trying to conceive)' } });
        await say('Hi');
        expect(lastText()).toContain('*2.* Planning a baby (trying to conceive)');
        await say('2');
        expect(lastText()).toContain('Planning a baby (trying to conceive) ✅');
        expect((await session()).funnel_slug).toBe('preconception');
    });

    test('with only one program, there is nothing to choose', async () => {
        await db().collection('funnels').updateMany({ slug: { $ne: 'prenatal-onwards-care' } }, { $set: { status: 'archived' } });
        await say('Hi');
        expect(lastText()).not.toContain('Which program');
        expect(lastText()).toContain('What is your name?');
    });

    test('a new published funnel for a new course appears by itself', async () => {
        const course = new mongoose.Types.ObjectId();
        await db().collection('funnels').insertOne({
            _id: new mongoose.Types.ObjectId(), slug: 'postnatal-care', name: 'P101 Postnatal Care', share_token: 'share-d', status: 'published',
            published_at: new Date('2026-11-10'), template: 'p101_week1_v1', course_id: course, branding: {}, offer: {}, content: {}, language_options: [],
        });
        await say('Hi');
        expect(lastText()).toContain('*1.* Prenatal Onwards Care\n*2.* Postnatal Care\n*3.* Preconception Onwards Care');
    });

    test('a funnel named in the message is used', async () => {
        await say('Hi! I saw preconception on Instagram');
        expect((await session()).funnel_slug).toBe('preconception');
    });
});

describe('answers it cannot read', () => {
    test('the model reads an answer the parser could not', async () => {
        await say('Hi');
        await say('1');
        await say('Priya');
        await say('22 weeks');
        model.mockResolvedValueOnce({ role: 'assistant', content: '{"option": 2}' });
        await say('doosra baccha hai');
        expect(model).toHaveBeenCalledTimes(1);
        expect((await session()).answers.first_baby).toBe('second_plus');
    });

    test('the model reads a due date in words, checked like a typed one', async () => {
        await say('Hi');
        await say('1');
        await say('Priya');
        model.mockResolvedValueOnce({ role: 'assistant', content: '{"weeks": 20}' });
        await say('paanchva mahina chal raha hai');
        expect((await session()).answers.week).toBe(20);
        model.mockResolvedValueOnce({ role: 'assistant', content: '{"due_date": "2031-01-01"}' });
        await say('RESTART');
        await say('1');
        await say('Priya');
        await say('some time');
        expect((await session()).step).toBe('due_date');
        expect(lastText()).toContain("Sorry, I didn't understand the date");
    });

    test('asks again, and after three misses offers RESTART and the website', async () => {
        await say('Hi');
        await say('1');
        await say('Priya');
        await say('22 weeks');
        await say('hmm');
        expect(lastText()).toContain("Sorry, I didn't understand");
        expect(lastText()).toContain('Is this your first baby?');
        await say('what?');
        await say('??');
        expect(lastText()).toContain('type *START AGAIN*');
        expect(lastText()).not.toContain('/f/');
        expect((await session()).step).toBe('question');
    });

    test('a health worry gets the doctor / 108 message, then the question again', async () => {
        await say('Hi');
        await say('1');
        await say('Priya');
        await say('22 weeks');
        await say('I have bleeding since morning');
        expect(lastText()).toContain('please contact your doctor right away. In an emergency call 108.');
        expect(lastText()).toContain('Is this your first baby?');
    });

    test('saying hi again part-way carries on where she was, without counting as a wrong answer', async () => {
        await say('Hi');
        await say('1');
        await say('Priya');
        await say('Hello');
        expect(lastText()).toContain("Welcome back! 😊 Let's continue.");
        expect(lastText()).toContain('When is your baby due?');
        expect(lastText()).not.toContain("didn't understand");
        expect((await session()).misses).toBe(0);
        await say('22 weeks');
        await say('1');
        await say('1');
        await say('1');
        await say('2');
        await say('namaste 🙏');
        expect(lastText()).toContain('Your plan is ready, Priya!');
        expect(rzp.subsCreate).not.toHaveBeenCalled();
    });

    test('voice notes and photos get a typed-answer request', async () => {
        await say('Hi');
        await say('1');
        await say('');
        expect(lastText()).toContain('Please type your answer');
        expect(lastText()).toContain('What is your name?');
    });

    test('RESTART starts over before payment', async () => {
        await say('Hi');
        await say('1');
        await say('Priya');
        await say('start again');
        expect((await session()).step).toBe('program');
        expect((await session()).name).toBeNull();
    });
});

describe('the payment link', () => {
    test('not YES: nothing is created', async () => {
        await toPlan();
        await say('what is autopay?');
        expect(rzp.subsCreate).not.toHaveBeenCalled();
        expect(lastText()).toContain('reply *YES* for the payment link');
    });

    test('an expired link is replaced by a fresh one', async () => {
        await toPlan();
        await say('yes');
        await db().collection('razorpay_subscriptions').updateMany({}, { $set: { expire_by: new Date(Date.now() - 10 * 60 * 1000) } });
        await say('link?');
        expect(lastText()).toContain('Your payment link has expired');
        expect((await session()).step).toBe('confirm');
        await say('yes');
        expect(rzp.subsCreate).toHaveBeenCalledTimes(2);
        expect(lastText()).toContain('https://rzp.io/i/link2');
        expect(await db().collection('razorpay_subscriptions').countDocuments({ state: 'expired' })).toBe(1);
    });

    test('Razorpay failing: she is told, and can try again', async () => {
        await toPlan();
        rzp.subsCreate.mockRejectedValueOnce(new Error('rzp down'));
        await say('yes');
        expect(lastText()).toContain("payment link didn't open");
        expect((await session()).step).toBe('confirm');
        await say('yes');
        expect(lastText()).toContain('https://rzp.io/i/link');
    });

    test('someone who already has the program is not sold it again', async () => {
        const id = new mongoose.Types.ObjectId();
        await db().collection('profiles').insertOne({ _id: id, first_name: 'Asha', phone: PHONE, role: 'student', email: 'a@x.invalid' });
        // Paid but inactive elsewhere does not count; an active enrollment in this funnel's course does.
        await say('Hi');
        await say('1');
        await db().collection('enrollments').insertOne({ student_id: id, course_id: courseHi, payment_status: 'paid', status: 'active', expire_date: new Date(Date.now() + 10 * 864e5) });
        await say('22 weeks');
        await say('1');
        await say('1');
        expect(lastText()).toContain('You already have this course');
        expect((await session()).step).toBe('done');
    });
});

describe('the MSG91 webhook', () => {
    test('a new number is taken into the funnel; STOP is not', async () => {
        const res = await request(app).post(`/api/msg91/inbound?token=${TOKEN}`)
            .send({ customerNumber: PHONE, text: 'Hi', messageId: 'wamid.F1' });
        expect(res.status).toBe(200);
        await vi.waitFor(() => expect(sentTexts().some((t) => t.includes('Please help us understand where you are'))).toBe(true));

        sendText.mockClear();
        await request(app).post(`/api/msg91/inbound?token=${TOKEN}`).send({ customerNumber: PHONE, text: 'STOP', messageId: 'wamid.F2' });
        await new Promise((r) => setTimeout(r, 50));
        expect(sentTexts().some((t) => t.includes('Which program'))).toBe(false);
    });
});

describe('tap-to-answer buttons', () => {
    test('options go as buttons, a long list as a list, the plan as a YES button; taps answer through the webhook', async () => {
        sendInteractive.mockResolvedValue(ok());
        const lastTap = () => sendInteractive.mock.calls.slice(-1)[0][1];
        const tap = async (id: string, messageId: string, type = 'button_reply') => {
            const res = await request(app).post(`/api/msg91/inbound?token=${TOKEN}`).send({
                customerNumber: PHONE, contentType: 'interactive', text: '',
                interactive: JSON.stringify({ type, [type]: { id, title: 'whatever' } }), uuid: messageId,
            });
            expect(res.status).toBe(200);
        };

        await db().collection('funnels').updateOne({ slug: 'prenatal-onwards-care' }, { $set: { whatsapp_label: 'I am pregnant' } });
        await db().collection('funnels').updateOne({ slug: 'preconception' }, { $set: { whatsapp_label: 'Planning pregnancy' } });
        await say('Hi');
        expect(sendText).not.toHaveBeenCalled();
        // Both menu names fit WhatsApp's 20-character button limit: two buttons.
        expect(lastTap()).toMatchObject({ type: 'button', buttons: [{ id: '1', title: 'I am pregnant' }, { id: '2', title: 'Planning pregnancy' }] });
        expect(lastTap().body).toContain('Please help us understand where you are');
        expect(lastTap().body).not.toContain('*1.*');

        await tap('1', 'wamid.T1');
        await vi.waitFor(async () => expect((await session()).step).toBe('name'));
        await say('Priya');
        await say('22 weeks');
        expect(lastTap()).toMatchObject({ type: 'button', buttons: [{ id: '1', title: 'First baby' }, { id: '2', title: 'Second or more' }] });

        await tap('2', 'wamid.T2');
        await vi.waitFor(async () => expect((await session()).answers.first_baby).toBe('second_plus'));
        // Only messages with nothing to tap went as plain text.
        expect(sentTexts().some((t) => t.includes('*1.*') || t.includes('Reply *YES*'))).toBe(false);
    });
});


describe('the short flow (prenatal)', () => {
    beforeEach(async () => {
        await db().collection('funnels').updateOne({ _id: funnelId }, {
            $set: {
                whatsapp_short_flow: true,
                whatsapp_intro_videos: 'English: https://event.webinarjam.com/en\nHindi: https://event.webinarjam.com/hi',
                trainer: { name: 'Rita', video_url: 'https://www.youtube.com/watch?v=rita40' },
                'branding.support_phone': '+91 84606 03870',
                'content.week_one.rows': [
                    { day_of_week: 6, session_title: "Q&A with Rita ma'am" },
                    { day_of_week: 1, session_title: 'Prenatal Yoga (Routine 1)' },
                    { day_of_week: 4, session_title: 'Pregnancy Awareness Session' },
                ],
            },
        });
    });

    test('name, due date, language, plan with videos and the link straight after; paid; batch; address', async () => {
        const { sendDueGoAheads } = await import('@/services/WhatsappFunnel/whatsappFunnel.service');
        await say('Hi');
        expect(lastText()).toContain("Namaste 🙏 Welcome to Rita's Pregnancy 101!\n\nThank you for choosing a healthy pregnancy 🌸\n\nPlease help us understand where you are 👇");
        await say('1');
        // No program echo and no offer line: congratulations, then her name.
        expect(lastText()).toBe('Congratulations on your pregnancy! 🎉\n\nWhat is your name? 😊');
        await say('Priya Sharma');
        await say('22 weeks');
        // No quiz questions: straight to language.
        expect(lastText()).toContain('*22 weeks* pregnant');
        expect(lastText()).toContain('Which language');
        expect(await db().collection('funnelleads').countDocuments()).toBe(1);

        await say('2');
        // Two messages: the plan, then the payment link.
        const plan = sentTexts().slice(-2)[0];
        expect(plan).toContain('Here is your 7-day plan, Priya!');
        expect(plan).toMatch(/Mon: Prenatal Yoga \(Routine 1\)\nThu: Pregnancy Awareness Session\nSat: Q&A with Rita ma'am/);
        expect(plan).toContain("Sat: Q&A with Rita ma'am\nSun: Partner Yoga");
        // The introduction class is kept for the unpaid follow-up, not the plan.
        expect(plan).not.toContain('webinarjam');
        expect(plan).toContain("Rita ma'am sent you a special message:\nhttps://www.youtube.com/watch?v=rita40");
        expect(plan).toContain('Just *₹99* for 7 days of guided classes');
        expect(plan).toContain('You can choose your batch timings after joining');
        expect(plan).toContain('up to ₹1,500 a month');
        expect(plan).not.toContain('Class time');
        expect(lastText()).toContain('Ready to start your 7-day pre-recorded classes');
        expect(lastText()).toContain('https://rzp.io/i/link1');
        expect(lastText()).not.toContain('*1.*');
        expect(rzp.subsCreate).toHaveBeenCalledTimes(1);
        expect(rzp.subsCreate.mock.calls[0][0].notes).toMatchObject({ course_id: String(courseHi) });
        expect(rzp.subsCreate.mock.calls[0][0].notes.batch_id ?? '').toBe('');
        expect((await session()).step).toBe('awaiting_payment');

        // Marked as a WhatsApp purchase, here and on Razorpay.
        expect(rzp.subsCreate.mock.calls[0][0].notes.channel).toBe('whatsapp');
        expect((await Subscription.findOne({}).lean()).channel).toBe('whatsapp');
        await db().collection('razorpay_subscriptions').insertOne({ ...(await Subscription.findOne({}).lean()), _id: new mongoose.Types.ObjectId(), razorpay_subscription_id: 'sub_OLD_WEB', channel: undefined, state: 'created', student_id: new mongoose.Types.ObjectId() });
        const list = async (channel: string) => ((await new SubsRepo().listForAdmin({ state: 'created', channel })) as any).data.subscriptions.map((x: any) => x.razorpay_subscription_id);
        expect(await list('whatsapp')).toEqual(['sub_TEST1']);
        expect(await list('website')).toEqual(['sub_OLD_WEB']);
        expect(((await new SubsRepo().listForAdmin({ state: 'all' })) as any).data.subscriptions).toHaveLength(2);

        // The retry has nothing to do.
        expect(await sendDueGoAheads(new Date(Date.now() + 10 * 60 * 1000))).toBe(0);

        // Anything else: the link again and the support number.
        await say('is yoga safe for me?');
        expect(lastText()).toContain('https://rzp.io/i/link1');
        expect(lastText()).toContain('+91 84606 03870');

        // Paid: the batch time is asked now, and today's class link waits for it.
        const sub = await Subscription.findOne({ razorpay_subscription_id: 'sub_TEST1' });
        await new SubsRepo().handleAuthenticated(sub, { payload: { subscription: { entity: { id: 'sub_TEST1', status: 'authenticated', paid_count: 0 } } } }, 'evt_s1');
        await vi.waitFor(() => expect(sentTexts().some((t) => t.includes('Payment done'))).toBe(true));
        expect(lastText()).toContain('What time is best for your class?');
        expect((await session()).step).toBe('batch');

        await say('2');
        expect(lastText()).toContain('Your class time: *7:30 PM*');
        expect(lastText()).toContain('Where should the book go?');
        const profile: any = await db().collection('profiles').findOne({});
        expect((await db().collection('batches').findOne({ _id: batchHiEvening }))!.students.map(String)).toContain(String(profile._id));
        expect(await db().collection('razorpay_subscriptions').findOne({ _id: sub._id })).toMatchObject({ batch_id: batchHiEvening, batch_joined: true });

        await say('Flat 302, Shanti Nagar, Baner Road, Pune 411045');
        expect(lastText()).toContain('Address saved');
        expect((await session()).step).toBe('done');
    });

    test('not paid 30 minutes after the link: the introduction class in her language, once', async () => {
        const { sendDueIntroFollowUps } = await import('@/services/WhatsappFunnel/whatsappFunnel.service');
        for (const t of ['Hi', '1', 'Priya', '22 weeks', '2']) await say(t);
        const s = await session();
        expect(s.step).toBe('awaiting_payment');
        const at = (min: number) => new Date(new Date(s.go_ahead_sent_at).getTime() + min * 60 * 1000);

        expect(await sendDueIntroFollowUps(at(29))).toBe(0);
        // Link still open: it comes again under the video.
        await db().collection('razorpay_subscriptions').updateOne({}, { $set: { expire_by: at(120) } });
        expect(await sendDueIntroFollowUps(at(31))).toBe(1);
        expect(lastText()).toContain('Watch our introduction class:\nhttps://event.webinarjam.com/hi');
        expect(lastText()).toContain('https://rzp.io/i/link1');
        expect(await sendDueIntroFollowUps(at(60))).toBe(0);
        expect((await session()).step).toBe('awaiting_payment');
    });

    test('the introduction follow-up offers a fresh link when hers ran out, and skips anyone who paid', async () => {
        const { sendDueIntroFollowUps } = await import('@/services/WhatsappFunnel/whatsappFunnel.service');
        for (const t of ['Hi', '1', 'Priya', '22 weeks', '1']) await say(t);
        const s = await session();
        const later = new Date(new Date(s.go_ahead_sent_at).getTime() + 31 * 60 * 1000);
        await db().collection('razorpay_subscriptions').updateOne({}, { $set: { expire_by: new Date(Date.now() - 10 * 60 * 1000) } });
        expect(await sendDueIntroFollowUps(later)).toBe(1);
        expect(lastText()).toContain('https://event.webinarjam.com/en');
        expect(lastText()).toContain("Reply *YES* and I'll send you a fresh payment link");
        expect((await session()).step).toBe('confirm');
        await say('yes');
        expect(lastText()).toContain('https://rzp.io/i/link2');

        // Someone who has paid is left alone.
        await db().collection('whatsapp_funnel_sessions').updateOne({}, { $set: { intro_followup_sent_at: null, step: 'awaiting_payment' } });
        await db().collection('razorpay_subscriptions').updateOne({ razorpay_subscription_id: 'sub_TEST2' }, { $set: { state: 'authenticated' } });
        expect(await sendDueIntroFollowUps(new Date(Date.now() + 60 * 60 * 1000))).toBe(0);
    });

    test('a link that fails with the plan is sent 5 minutes later, once', async () => {
        const { sendDueGoAheads } = await import('@/services/WhatsappFunnel/whatsappFunnel.service');
        rzp.subsCreate.mockRejectedValueOnce(new Error('razorpay down'));
        for (const t of ['Hi', '1', 'Priya', '22 weeks', '1']) await say(t);
        expect(lastText()).toContain("didn't open");
        const s = await session();
        expect(s.step).toBe('confirm');
        expect(await sendDueGoAheads(new Date(new Date(s.offer_sent_at).getTime() + 4 * 60 * 1000))).toBe(0);
        const later = new Date(new Date(s.offer_sent_at).getTime() + 5 * 60 * 1000 + 1000);
        expect(await sendDueGoAheads(later)).toBe(1);
        expect(await sendDueGoAheads(later)).toBe(0);
        expect(lastText()).toContain('https://rzp.io/i/link');
        expect((await session()).step).toBe('awaiting_payment');
    });
});

describe('questions answered by the AI', () => {
    const isQa = (c: any[]) => String(c[0]?.[0]?.content ?? '').includes('WhatsApp helper');
    const qaCalls = () => model.mock.calls.filter(isQa);
    /** The question-answering call gets `content`; the answer reader keeps its default. */
    const qaReplies = (content: string | (() => never)) => model.mockImplementation(async (messages: any[]) => {
        if (!String(messages[0]?.content ?? '').includes('WhatsApp helper')) return { role: 'assistant', content: '{"option": null}' };
        if (typeof content === 'function') return content();
        return { role: 'assistant', content };
    });
    const answer = (reply: string) => JSON.stringify({ type: 'answer', reply });

    beforeEach(async () => {
        await db().collection('funnels').updateOne({ _id: funnelId }, {
            $set: {
                'branding.support_phone': '+91 84606 03870',
                'offer.includes': ['Five sessions, Monday to Friday, in your batch time'],
                'offer.partner_bonus_text': 'Your husband joins the labour-preparation sessions on the same link.',
                'content.faq': [{ question: 'What if I miss a class?', answer: 'Every class is recorded for you.' }],
            },
        });
    });

    async function toDueDate() {
        await say('Hi');
        await say('1');
        await say('Priya Sharma');
    }

    test('a question is answered from the funnel, then the same question again; not a miss', async () => {
        qaReplies(answer('7 din ki pre-recorded classes hain, sirf *₹99* mein 😊'));
        await toDueDate();
        await say('Kitne din ki class hai?');
        expect(lastText()).toBe('7 din ki pre-recorded classes hain, sirf *₹99* mein 😊\n\n' +
            'When is your baby due? 🤰\nFor example: *14 March 2027*\n\nNot sure of the date? Just tell me the month, like *5 months*.');
        const s = await session();
        expect(s.step).toBe('due_date');
        expect(s.misses).toBe(0);
        expect(s.qa_count).toBe(1);
        expect(s.last_question).toBe('Kitne din ki class hai?');
        expect(s.last_answer).toContain('₹99');

        // The model was given the funnel's facts, and the stronger model.
        const [messages, , , modelName] = qaCalls()[0];
        const facts = messages[1].content as string;
        expect(facts).toContain('₹99 for the first 7 days');
        expect(facts).toContain('Then ₹1,000 per month');
        expect(facts).toContain('Q: What if I miss a class?\nA: Every class is recorded for you.');
        expect(facts).toContain('husband joins');
        expect(facts).toContain('+91 84606 03870');
        expect(facts).toContain('Kitne din ki class hai?');
        expect(modelName).toBe(env.whatsappFunnelQaModel);

        // And the funnel carries on.
        await say('22 weeks');
        expect((await session()).step).toBe('question');
    });

    test('a question it cannot answer gets the support number', async () => {
        qaReplies('{"type": "unknown"}');
        await toDueDate();
        await say('Do you have an office in Pune I can visit?');
        expect(lastText()).toContain("I'm not sure about that 🙏");
        expect(lastText()).toContain('When is your baby due?');
        expect(lastText()).toContain('Need help? Call or WhatsApp us on *+91 84606 03870* 📞');
        const s = await session();
        expect(s.misses).toBe(1);
        expect(s.last_question).toContain('office in Pune');
        expect(s.last_answer).toBeNull();
    });

    test('a badly typed answer is still asked again as before', async () => {
        qaReplies('{"type": "not_a_question"}');
        await toDueDate();
        await say('next to next month');
        expect(lastText()).toContain("Sorry, I didn't understand the date");
        expect(lastText()).not.toContain("I'm not sure");
        expect((await session()).last_question).toBeNull();
    });

    test('health questions never go to the model', async () => {
        qaReplies(answer('should never be sent'));
        await toDueDate();
        await say('Is it safe to do yoga with back pain?');
        expect(qaCalls()).toHaveLength(0);
        expect(lastText()).toContain('please contact your doctor right away');
        expect(lastText()).toContain('+91 84606 03870');
        expect(lastText()).not.toContain('should never be sent');
    });

    test('a question on the name step is not taken as her name', async () => {
        qaReplies(answer('Just ₹99 for 7 days 😊'));
        await say('Hi');
        await say('1');
        await say('How much is it?');
        expect(lastText()).toBe('Just ₹99 for 7 days 😊\n\nWhat is your name? 😊');
        const s = await session();
        expect(s.step).toBe('name');
        expect(s.name).toBeNull();
        await say('Priya Sharma');
        expect((await session()).name).toBe('Priya Sharma');
        // A name is never sent to the model.
        expect(qaCalls()).toHaveLength(1);
    });

    test('normal answers never ask the model a question', async () => {
        qaReplies(answer('x'));
        await toPlan();
        expect((await session()).step).toBe('confirm');
        expect(qaCalls()).toHaveLength(0);
    });

    test('on the plan: the answer, then reply YES (a button)', async () => {
        qaReplies(answer('Autopay pays the monthly fee from your UPI. You can stop it anytime 😊'));
        await toPlan();
        await say('what is autopay?');
        expect(rzp.subsCreate).not.toHaveBeenCalled();
        expect(lastText()).toBe('Autopay pays the monthly fee from your UPI. You can stop it anytime 😊\n\nReply *YES* to get the payment link 👍');
        sendInteractive.mockResolvedValue(ok());
        await say('can my husband join?');
        const tapped = sendInteractive.mock.calls.slice(-1)[0][1];
        expect(tapped.buttons).toEqual([{ id: 'yes', title: 'YES 👍' }]);
    });

    test('waiting for payment: the answer, then her link again', async () => {
        await db().collection('funnels').updateOne({ _id: funnelId }, { $set: { whatsapp_short_flow: true } });
        qaReplies(answer('Classes are pre-recorded videos, and the link comes here before every scheduled class 😊'));
        await say('Hi');
        await say('1');
        await say('Priya Sharma');
        await say('22 weeks');
        await say('2');
        expect((await session()).step).toBe('awaiting_payment');
        await say('how will I join the class?');
        expect(lastText()).toContain('Classes are pre-recorded videos');
        expect(lastText()).toContain('Here is your payment link again 👇\nhttps://rzp.io/i/link1');
        // Her own link is one the answer may contain.
        expect(qaCalls()[0][0][1].content).toContain('Her payment link: https://rzp.io/i/link1');
    });

    test('wrong live-only answer from the model is not sent', async () => {
        await db().collection('funnels').updateOne({ _id: funnelId }, { $set: { whatsapp_short_flow: true } });
        qaReplies(answer('Classes are live on video, and there are no recordings.'));
        await say('Hi');
        await say('1');
        await say('Priya Sharma');
        await say('22 weeks');
        await say('2');
        await say('is this recorded?');
        expect(lastText()).not.toContain('live on video');
        expect(lastText()).toContain("I'm not sure about that 🙏");
        expect(lastText()).toContain('+91 84606 03870');
    });

    test('an answer with a link that is not in the facts is not sent', async () => {
        qaReplies(answer('Pay here: https://evil.example/pay'));
        await toDueDate();
        await say('Where do I pay?');
        expect(lastText()).not.toContain('evil.example');
        expect(lastText()).toContain("I'm not sure about that 🙏");
        expect(lastText()).toContain('+91 84606 03870');
    });

    test('the model failing gets the support number', async () => {
        qaReplies(() => { throw new Error('timeout of 12000ms exceeded'); });
        await toDueDate();
        await say('What time are the classes?');
        expect(lastText()).toContain("I'm not sure about that 🙏");
        expect(lastText()).toContain('+91 84606 03870');
    });

    test('after 10 questions, only the support number', async () => {
        qaReplies(answer('An answer'));
        await toDueDate();
        await Session.updateOne({ phone: PHONE }, { $set: { qa_count: 10 } });
        await say('What time are the classes?');
        expect(qaCalls()).toHaveLength(0);
        expect(lastText()).toContain("I'm not sure about that 🙏");
        expect(lastText()).toContain('+91 84606 03870');
    });

    test('a question instead of picking a program is answered, then the menu again', async () => {
        qaReplies(answer('Pre-recorded classes with Rita ma\'am for your pregnancy 🌸'));
        await say('Hi');
        await say('What is this program about?');
        expect(lastText()).toContain("Pre-recorded classes with Rita ma'am");
        expect(lastText()).toContain('Please help us understand where you are');
        expect((await session()).step).toBe('program');
    });

    test('switched off: exactly as before', async () => {
        env.whatsappFunnelQa = false;
        try {
            qaReplies(answer('An answer'));
            await toDueDate();
            await say('What time are the classes?');
            expect(qaCalls()).toHaveLength(0);
            expect(lastText()).toContain("Sorry, I didn't understand the date");
        } finally {
            env.whatsappFunnelQa = true;
        }
    });
});

describe('a former student', () => {
    beforeEach(async () => {
        const id = new mongoose.Types.ObjectId();
        await db().collection('profiles').insertOne({ _id: id, first_name: 'Asha', phone: PHONE, role: 'student', email: 'a@x.invalid' });
        await db().collection('enrollments').insertOne({ student_id: id, course_id: courseEn, payment_status: 'paid', status: 'active', expire_date: new Date(Date.now() - 864e5) });
    });

    test('with a problem goes to the student assistant, which knows her account', async () => {
        await setAutomationEnabled('whatsapp_assistant', true, 'test');
        expect(await say("my class link isn't coming")).toBe(false);
        expect(sendText).not.toHaveBeenCalled();
        expect(await session()).toBeNull();
    });

    test('saying Hi, or an ad message naming a program, still lets her rejoin', async () => {
        await setAutomationEnabled('whatsapp_assistant', true, 'test');
        expect(await say('Hi')).toBe(true);
        expect(lastText()).toContain('Please help us understand where you are');
        await Session.deleteMany({});
        expect(await say('I want to join prenatal-onwards-care')).toBe(true);
    });

    test('with the assistant switched off, the funnel answers as before', async () => {
        expect(await say("my class link isn't coming")).toBe(true);
    });
});
