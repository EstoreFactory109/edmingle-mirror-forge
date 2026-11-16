import { describe, it, expect } from 'vitest';
import { extractUrls, isMedicalConcern, isSafeReply, toWhatsAppText } from '@/services/Assistant/safety';

describe('medical gate', () => {
    it.each([
        'I have some bleeding since morning',
        'little spotting today, is it normal?',
        'severe pain in lower back',
        'baby is not moving much since yesterday',
        'fewer kicks today',
        'I feel dizzy after class',
        'can I take a paracetamol tablet?',
        'is it safe to do this in 3rd trimester',
        'mujhe pet me dard ho raha hai',
        'thoda khoon aaya',
        'baccha hil nahi raha',
        'मुझे बुखार है',
        'पेट में दर्द',
        'मला ताप आला आहे',
        'पोटात दुखत आहे',
        'which goli should I take',
        'my BP is high',
    ])('hands over: %s', (text) => {
        expect(isMedicalConcern(text)).toBe(true);
    });

    it.each([
        'when is my next class?',
        'send me yesterday recording',
        'kal ki class ka link bhejo',
        'my class is painful to join on this phone',
        'what is my plan amount',
        'मेरी अगली क्लास कब है?',
        'पुढचा वर्ग कधी आहे?',
        'thank you Rita!',
    ])('does not hand over: %s', (text) => {
        expect(isMedicalConcern(text)).toBe(false);
    });
});

describe('reply check', () => {
    const tool = 'https://app.pregnancy101.in/r/abc123';

    it('allows only links a tool returned', () => {
        expect(isSafeReply(`Join here: ${tool}.`, [tool])).toBe(true);
        expect(isSafeReply('Join here: https://zoom.us/j/999', [tool])).toBe(false);
        // Provider-agnostic: an invented Google Meet link is refused too, a tool-returned one is fine.
        expect(isSafeReply('Join here: https://meet.google.com/abc-mnop-xyz', [tool])).toBe(false);
        expect(isSafeReply('Join here: https://meet.google.com/abc-mnop-xyz', ['https://meet.google.com/abc-mnop-xyz'])).toBe(true);
        expect(isSafeReply('No link today, see you tomorrow!', [])).toBe(true);
    });

    it('refuses anything that reads like a dose', () => {
        expect(isSafeReply('Take 500 mg twice a day', [])).toBe(false);
        expect(isSafeReply('2 tablets after food', [])).toBe(false);
        expect(isSafeReply('Your class is at 9:30 AM, 60 minutes long', [])).toBe(true);
    });

    it('finds links without trailing punctuation', () => {
        expect(extractUrls(`a ${tool}, b https://x.y/z.`)).toEqual([tool, 'https://x.y/z']);
    });
});

describe('WhatsApp formatting', () => {
    it('turns markdown into what WhatsApp shows', () => {
        expect(toWhatsAppText('Join: [Join Class](https://a.in/r/x). **Password:** p1\n### Note'))
            .toBe('Join: Join Class: https://a.in/r/x. *Password:* p1\nNote');
        expect(toWhatsAppText('[https://a.in/r/x](https://a.in/r/x)')).toBe('https://a.in/r/x');
    });

    it('a markdown link no longer hides a link from the check', () => {
        expect(extractUrls('[x](https://a.in/r/x)')).toEqual(['https://a.in/r/x']);
    });
});
