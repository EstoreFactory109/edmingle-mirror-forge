import { describe, it, expect, vi, beforeEach } from 'vitest';

const model = vi.hoisted(() => vi.fn());
vi.mock('@/services/Assistant/openaiChat', () => ({ callChatModel: model }));

import { env } from '@/config/configurations';
import { answerLeadQuestion, funnelFacts, looksLikeQuestion } from '@/services/WhatsappFunnel/answerQuestion';

const NOW = new Date('2026-11-11T08:00:00+05:30');

const funnel = {
    name: 'P101 Prenatal Onwards Care',
    branding: { org_name: "Rita's Pregnancy 101", support_phone: '+91 84606 03870' },
    trainer: { name: 'Rita Singha', bio: '15 years teaching.', video_url: 'https://www.youtube.com/watch?v=rita40' },
    offer: {
        first_period_amount: 9900, first_period_days: 7, first_period_refundable: false,
        recurring_amount: 100000, recurring_interval: 'monthly', mandate_max_amount: 100000,
        includes: ["Saturday Q&A with Rita ma'am"],
        mandate_facts: ['On {{start_date}}, {{recurring_amount}} is debited and then monthly.'],
        footnote: 'The {{first_amount}} buys the week outright and is not refunded.',
    },
    language_options: [
        { id: 'english', label: 'English', batch_options: [{ id: 'b1', label: '7:30 AM' }] },
        { id: 'hindi', label: 'Hindi', batch_options: [{ id: 'b2', label: '7:30 PM' }] },
    ],
    content: {
        week_one: { rows: [{ day_of_week: 1, session_title: 'Prenatal Yoga (Routine 1)' }] },
        faq: [{ question: 'Will my {{first_amount}} be refunded?', answer: 'No, the {{first_amount}} buys the first week.' }],
    },
};
const ctx = { stepPrompt: 'What is your name? 😊', paymentLink: 'https://rzp.io/i/abc', introVideo: 'https://event.webinarjam.com/en' };
const reply = (content: string) => model.mockResolvedValueOnce({ role: 'assistant', content });

describe('funnelFacts', () => {
    it('holds the offer, Autopay, week, languages, times, FAQ and support number, placeholders filled', () => {
        const facts = funnelFacts(funnel, ctx, NOW);
        expect(facts).toContain('Price: ₹99 for the first 7 days of guided pre-recorded classes (not refundable).');
        expect(facts).toContain('Then ₹1,000 per month, from 18 November, paid automatically by UPI Autopay (limit ₹1,000).');
        expect(facts).toContain('Autopay: On 18 November, ₹1,000 is debited and then monthly.');
        expect(facts).toContain('Payment: The ₹99 buys the week outright and is not refunded.');
        expect(facts).toContain('- Monday: Prenatal Yoga (Routine 1)');
        expect(facts).toContain('- Sunday: Partner Yoga');
        expect(facts).toContain('Class languages: English, Hindi');
        expect(facts).toContain('7:30 AM, 7:30 PM');
        expect(facts).toContain('Q: Will my ₹99 be refunded?\nA: No, the ₹99 buys the first week.');
        expect(facts).toContain('Teacher: Rita Singha. 15 years teaching.');
        expect(facts).toContain('Her payment link: https://rzp.io/i/abc');
        expect(facts).toContain('Support phone / WhatsApp: +91 84606 03870');
        expect(facts).not.toContain('{{');
    });
});

describe('looksLikeQuestion', () => {
    it.each([
        'How much is it?', 'what is autopay', 'Kitne din ki class hai', 'kab se start hoga', 'fees kitni hai?',
        'क्लास कब है', 'किती पैसे लागतील', 'can my husband join', 'Is there a recording',
    ])('a question: %s', (text) => expect(looksLikeQuestion(text)).toBe(true));

    it.each(['Priya', 'Priya Sharma', 'My name is Anjali', 'प्रिया', 'Kavita Deshmukh', ''])('not a question: %s', (text) =>
        expect(looksLikeQuestion(text)).toBe(false));
});

describe('answerLeadQuestion', () => {
    beforeEach(() => {
        model.mockReset();
        (env as any).openaiApiKey = 'test-key';
    });

    it('returns the answer, as WhatsApp text, using the QA model', async () => {
        reply('{"type":"answer","reply":"**7 days** of pre-recorded classes for ₹99 😊"}');
        expect(await answerLeadQuestion('how many days?', funnel, ctx, NOW)).toEqual({ kind: 'answer', reply: '*7 days* of pre-recorded classes for ₹99 😊' });
        expect(model.mock.calls[0][3]).toBe(env.whatsappFunnelQaModel);
    });

    it('rejects model answers that wrongly call classes live-only', async () => {
        reply('{"type":"answer","reply":"Classes are live on video. There are no recordings."}');
        expect((await answerLeadQuestion('is this recorded?', funnel, ctx, NOW)).kind).toBe('unknown');
    });

    it('allows only links from the facts', async () => {
        reply('{"type":"answer","reply":"Watch: https://event.webinarjam.com/en"}');
        expect((await answerLeadQuestion('video?', funnel, ctx, NOW)).kind).toBe('answer');
        reply('{"type":"answer","reply":"Watch: https://made-up.example/video"}');
        expect((await answerLeadQuestion('video?', funnel, ctx, NOW)).kind).toBe('unknown');
    });

    it.each([
        ['not covered', '{"type":"unknown"}'],
        ['broken JSON', 'Sure! The answer is 7 days'],
        ['empty reply', '{"type":"answer","reply":""}'],
        ['medical reply', '{"type":"answer","reply":"Mild cramps are normal, take rest."}'],
        ['too long', JSON.stringify({ type: 'answer', reply: 'a'.repeat(701) })],
    ])('%s: unknown, so she gets the support number', async (_name, content) => {
        reply(content);
        expect((await answerLeadQuestion('a question', funnel, ctx, NOW)).kind).toBe('unknown');
    });

    it('tells an answer attempt from a question', async () => {
        reply('{"type":"not_a_question"}');
        expect((await answerLeadQuestion('priya s', funnel, ctx, NOW)).kind).toBe('not_a_question');
    });

    it('never sends a health question to the model, and survives the model failing', async () => {
        expect((await answerLeadQuestion('I have bleeding, is it safe?', funnel, ctx, NOW)).kind).toBe('unknown');
        expect(model).not.toHaveBeenCalled();
        model.mockRejectedValueOnce(new Error('timeout'));
        expect((await answerLeadQuestion('what time?', funnel, ctx, NOW)).kind).toBe('unknown');
    });
});
