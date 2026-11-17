import { describe, it, expect } from 'vitest';
import { tappedReplyId, toInteractive } from '@/services/WhatsappFunnel/buttons';

describe('toInteractive', () => {
    it('makes up to three short options into reply buttons, without the numbers in the text', () => {
        const msg = toInteractive('Thank you!\n\nIs this your first baby?\n\n*1.* First baby\n*2.* Second or more\n\n👉 Just reply with the number');
        expect(msg).toEqual({
            type: 'button',
            body: 'Thank you!\n\nIs this your first baby?\n\n👇 Tap your answer',
            buttons: [{ id: '1', title: 'First baby' }, { id: '2', title: 'Second or more' }],
        });
    });

    it('makes more options, or long ones, into a list, keeping the full label as the description', () => {
        const msg = toInteractive('Pick a time\n\n*1.* 7:30 AM\n*2.* 9:30 AM\n*3.* 7:30 PM\n*4.* 9:30 PM\n\n👉 Just reply with the number');
        expect(msg?.type).toBe('list');
        expect(msg && msg.type === 'list' && msg.rows.map((r) => r.id)).toEqual(['1', '2', '3', '4']);

        const long = toInteractive('Program?\n\n*1.* Pregnancy classes (I am pregnant)\n*2.* Planning a baby (trying to conceive)');
        expect(long?.type).toBe('list');
        if (long?.type !== 'list') throw new Error('expected a list');
        expect(long.rows[0].title.length).toBeLessThanOrEqual(24);
        expect(long.rows[0].description).toBe('Pregnancy classes (I am pregnant)');
    });

    it('turns "Reply *YES*" into a YES button', () => {
        const msg = toInteractive('Your plan\n₹99 today\n\nReply *YES* to get the payment link 👍');
        expect(msg).toEqual({ type: 'button', body: 'Your plan\n₹99 today\n\nTap *YES* to get the payment link 👍', buttons: [{ id: 'yes', title: 'YES 👍' }] });
    });

    it('leaves ordinary messages, odd numbering and over-long lists as text', () => {
        expect(toInteractive('What is your name? 😊')).toBeNull();
        expect(toInteractive('*1.* A\n*3.* B')).toBeNull();
        expect(toInteractive(Array.from({ length: 11 }, (_, i) => `*${i + 1}.* Option ${i + 1}`).join('\n'))).toBeNull();
        expect(toInteractive(`${'x'.repeat(1100)}\n*1.* A\n*2.* B`)).toBeNull();
    });
});

describe('tappedReplyId', () => {
    it('reads a tapped button or list row, as an object or a JSON string', () => {
        expect(tappedReplyId({ type: 'button_reply', button_reply: { id: '2', title: 'Second or more' } })).toBe('2');
        expect(tappedReplyId(JSON.stringify({ type: 'list_reply', list_reply: { id: '4', title: '9:30 PM' } }))).toBe('4');
        expect(tappedReplyId({ interactive: { button_reply: { id: 'yes' } } })).toBe('yes');
        expect(tappedReplyId(undefined)).toBe('');
        expect(tappedReplyId('not json')).toBe('');
        expect(tappedReplyId({})).toBe('');
    });
});
