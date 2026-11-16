import { describe, it, expect } from 'vitest';
import {
    dueDateFromWeeks, matchOption, parseAddress, parseDueDate, parseName, weekForDueDate,
    GREETING_PATTERN, RESTART_PATTERN, YES_PATTERN
} from '@/services/WhatsappFunnel/parse';

// Wednesday 11 Nov 2026, 8:00 AM IST.
const NOW = new Date('2026-11-11T08:00:00+05:30');

describe('matchOption', () => {
    const baby = [{ id: 'first', label: 'First baby' }, { id: 'second_plus', label: 'Second or more' }];
    const times = [
        { id: 'b_0730', label: '7:30 AM' }, { id: 'b_0930', label: '9:30 AM' },
        { id: 'b_1930', label: '7:30 PM' }, { id: 'b_2130', label: '9:30 PM' }, { id: 'b_1130', label: '11:30 AM' },
    ];

    it.each([
        ['1', 0], ['2', 1], ['2.', 1], ['option 2', 1], ['२', 1], [' First baby ', 0], ['second', 1], ['first baby please', 0],
    ])('reads %s', (text, index) => {
        expect(matchOption(text, baby)).toBe(index);
    });

    it('refuses numbers outside the list and words that fit no option', () => {
        expect(matchOption('3', baby)).toBeNull();
        expect(matchOption('0', baby)).toBeNull();
        expect(matchOption('maybe', baby)).toBeNull();
        expect(matchOption('', baby)).toBeNull();
    });

    it('reads loosely typed times, but never guesses AM or PM', () => {
        expect(matchOption('9:30 am', times)).toBe(1);
        expect(matchOption('9.30pm', times)).toBe(3);
        expect(matchOption('930 PM', times)).toBe(3);
        expect(matchOption('11:30', times)).toBe(4);
        expect(matchOption('7:30', times)).toBeNull();
        expect(matchOption('3', times)).toBe(2);
    });
});

describe('parseDueDate', () => {
    it.each([
        ['14/03/2027', '2027-03-14'], ['14-3-27', '2027-03-14'], ['2027-03-14', '2027-03-14'], ['14.03.2027', '2027-03-14'],
        ['14 March 2027', '2027-03-14'], ['14th march', '2027-03-14'], ['March 14, 2027', '2027-03-14'], ['mar 14', '2027-03-14'],
        ['१४/०३/२०२७', '2027-03-14'], ['14/03', '2027-03-14'], ['20 Nov', '2026-11-20'],
    ])('reads %s', (text, iso) => {
        expect(parseDueDate(text, NOW)?.due_date).toBe(iso);
    });

    it('works out the week the way the website quiz does', () => {
        // 123 days to go: 40 - 17.6 = 22.4 -> week 22.
        expect(parseDueDate('14/03/2027', NOW)?.week).toBe(22);
        expect(weekForDueDate('2026-11-11', NOW)).toBe(40);
    });

    it('reads weeks and months pregnant', () => {
        expect(parseDueDate('22 weeks', NOW)).toEqual({ due_date: '2027-03-17', week: 22 });
        expect(parseDueDate('I am 22 weeks pregnant', NOW)?.week).toBe(22);
        expect(parseDueDate('5 months', NOW)?.week).toBe(22);
        expect(parseDueDate('22 हफ्ते', NOW)?.week).toBe(22);
        expect(dueDateFromWeeks(43, NOW)).toBeNull();
    });

    it('refuses impossible or out-of-range dates', () => {
        expect(parseDueDate('31/02/2027', NOW)).toBeNull();
        expect(parseDueDate('14/03/2029', NOW)).toBeNull();
        expect(parseDueDate('01/01/2026', NOW)).toBeNull();
        expect(parseDueDate('sometime in spring', NOW)).toBeNull();
        expect(parseDueDate('12 months', NOW)).toBeNull();
    });
});

describe('parseAddress', () => {
    it('takes the pincode and the city before it', () => {
        expect(parseAddress('Flat 302, Shanti Nagar, Baner Road, Pune 411045')).toEqual({
            address: 'Flat 302, Shanti Nagar, Baner Road', city: 'Pune', pincode: '411045',
        });
        expect(parseAddress('B-12 Green Park Society near City Mall Ahmedabad pin 380 015')).toEqual({
            address: 'B-12 Green Park Society near City Mall Ahmedabad', city: '', pincode: '380015',
        });
    });

    it('needs a real pincode and enough address', () => {
        expect(parseAddress('Flat 302, Shanti Nagar, Pune')).toBeNull();
        expect(parseAddress('Pune 411045')).toBeNull();
        expect(parseAddress('Flat 3, Shanti Nagar, Baner Road, Pune 011045')).toBeNull();
        expect(parseAddress('Call me on 9876543210 at Shanti Nagar Pune')).toBeNull();
    });
});

describe('parseName and replies', () => {
    it('reads a name, with or without a greeting', () => {
        expect(parseName('Priya')).toBe('Priya');
        expect(parseName('My name is Priya Sharma')).toBe('Priya Sharma');
        expect(parseName('Hi, I am Anjali.')).toBe('Anjali');
        expect(parseName('मेरा नाम प्रिया है')).toBe('प्रिया');
    });

    it('refuses things that are not names', () => {
        expect(parseName('9876543210')).toBeNull();
        expect(parseName('a')).toBeNull();
        expect(parseName('what is the price of this course for me')).toBeNull();
        expect(parseName('https://x.y')).toBeNull();
    });

    it('YES and RESTART', () => {
        for (const yes of ['yes', 'Yes please', 'ok', 'haan', 'हाँ', 'होय']) expect(YES_PATTERN.test(yes)).toBe(true);
        for (const no of ['no', 'not now', 'what is autopay']) expect(YES_PATTERN.test(no)).toBe(false);
        expect(RESTART_PATTERN.test('Restart')).toBe(true);
        for (const hi of ['Hi', 'hii', 'Hello ji', 'Namaste 🙏', 'नमस्ते', 'good morning!']) expect(GREETING_PATTERN.test(hi)).toBe(true);
        for (const not of ['hi my name is Priya', 'yes', '5 months', 'Hindi']) expect(GREETING_PATTERN.test(not)).toBe(false);
        expect(RESTART_PATTERN.test('restart my plan please')).toBe(false);
    });
});
