import { describe, test, expect } from 'vitest';
import {
    formatINR,
    interpolate,
    to12h,
    dayLabel,
    bareBatchTime,
    firstDebitDate,
    formatDebitDate,
    computeWeekFromDueDate,
} from '../lib/funnelCopy';

describe('formatINR', () => {
    test('renders whole rupees with no decimals', () => {
        // "₹899.00" on a landing page reads as a bug.
        expect(formatINR(9900)).toBe('₹99');
        expect(formatINR(89900)).toBe('₹899');
        expect(formatINR(100000)).toBe('₹1,000');
    });

    test('uses Indian digit grouping', () => {
        expect(formatINR(150000)).toBe('₹1,500');
        expect(formatINR(1000000)).toBe('₹10,000');
        expect(formatINR(10000000)).toBe('₹1,00,000');
    });

    test('reproduces the amounts the original page hardcoded', () => {
        expect(formatINR(9900)).toBe('₹99');
        expect(formatINR(89900)).toBe('₹899');
        expect(formatINR(150000)).toBe('₹1,500');
    });

    test('survives missing or malformed input without rendering NaN', () => {
        expect(formatINR(0)).toBe('₹0');
        expect(formatINR(null)).toBe('₹0');
        expect(formatINR(undefined)).toBe('₹0');
        expect(formatINR(Number.NaN)).toBe('₹0');
    });
});

describe('interpolate', () => {
    const vars = { first_amount: '₹99', recurring_amount: '₹899', start_date: '16 September', first_debit_day: 8 };

    test('fills known variables', () => {
        expect(interpolate('Then {{recurring_amount}}/month from day {{first_debit_day}}.', vars))
            .toBe('Then ₹899/month from day 8.');
    });

    test('handles repeats and surrounding whitespace in the tag', () => {
        expect(interpolate('{{first_amount}} now, {{ first_amount }} only', vars)).toBe('₹99 now, ₹99 only');
    });

    test('renders an unknown variable as empty, never as a raw placeholder', () => {
        // A visible "{{foo}}" on a paid-traffic destination is worse than an
        // awkward sentence.
        const out = interpolate('Pay {{nonexistent}} today', vars);
        expect(out).toBe('Pay  today');
        expect(out).not.toContain('{{');
    });

    test('treats an empty-string value as absent rather than printing nothing weird', () => {
        expect(interpolate('Hello {{name}}!', { name: '' })).toBe('Hello !');
    });

    test('passes through copy with no templates, and tolerates null input', () => {
        expect(interpolate('Plain copy.', vars)).toBe('Plain copy.');
        expect(interpolate(null, vars)).toBe('');
        expect(interpolate(undefined, vars)).toBe('');
    });

    test('reproduces the seeded FAQ and consent strings exactly', () => {
        // These two are the acceptance case for templating: the rendered output
        // must equal the literal the original page shipped.
        expect(interpolate(
            'No. The {{first_amount}} buys the full week outright, including the printed guide, so it is not refunded. The {{recurring_amount}} monthly plan can be cancelled before day {{first_debit_day}} and then nothing further is charged.',
            vars,
        )).toBe('No. The ₹99 buys the full week outright, including the printed guide, so it is not refunded. The ₹899 monthly plan can be cancelled before day 8 and then nothing further is charged.');

        expect(interpolate(
            'I approve a UPI Autopay mandate of up to {{mandate_max}} a month, starting {{start_date}}. I can cancel it any time from my UPI app.',
            { ...vars, mandate_max: '₹1,500' },
        )).toBe('I approve a UPI Autopay mandate of up to ₹1,500 a month, starting 16 September. I can cancel it any time from my UPI app.');
    });
});

describe('to12h / dayLabel', () => {
    test('matches the labels the original page hardcoded', () => {
        expect(['06:30', '10:00', '18:00', '17:00'].map(to12h))
            .toEqual(['6:30 AM', '10:00 AM', '6:00 PM', '5:00 PM']);
    });

    test('handles midnight and noon correctly', () => {
        expect(to12h('00:00')).toBe('12:00 AM');
        expect(to12h('12:00')).toBe('12:00 PM');
    });

    test('passes malformed input through rather than throwing', () => {
        expect(to12h('bad')).toBe('bad');
        expect(to12h('')).toBe('');
        expect(to12h(null)).toBe('');
    });

    test('dayLabel follows the 0 = Sunday convention used by BatchSchedule', () => {
        expect([0, 1, 2, 3, 4, 5, 6].map(dayLabel)).toEqual(['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']);
        expect(dayLabel(9)).toBe('');
    });
});

describe('bareBatchTime', () => {
    test('leaves the stored labels as they are', () => {
        expect(['7:00 AM', '10:00 PM'].map(bareBatchTime)).toEqual(['7:00 AM', '10:00 PM']);
    });

    test('strips an IST an admin typed in, so the buttons never show "IST IST"', () => {
        expect(bareBatchTime('7:00 AM IST')).toBe('7:00 AM');
        expect(bareBatchTime(' 7:00 AM ist ')).toBe('7:00 AM');
    });

    test('does not touch IST inside a word', () => {
        expect(bareBatchTime('Mist')).toBe('Mist');
    });
});

describe('firstDebitDate / formatDebitDate', () => {
    test('adds the offer first period to today', () => {
        const from = new Date('2026-09-09T10:00:00Z');
        expect(formatDebitDate(firstDebitDate(7, from))).toBe('16 September');
    });

    test('crosses a month boundary correctly', () => {
        const from = new Date('2026-09-28T10:00:00Z');
        expect(formatDebitDate(firstDebitDate(7, from))).toBe('5 October');
    });

    test('is driven by the offer rather than a hardcoded +7', () => {
        const from = new Date('2026-09-09T10:00:00Z');
        expect(formatDebitDate(firstDebitDate(5, from))).toBe('14 September');
        expect(formatDebitDate(firstDebitDate(14, from))).toBe('23 September');
    });

    test('does not mutate the date it was given', () => {
        const from = new Date('2026-09-09T10:00:00Z');
        const snapshot = from.getTime();
        firstDebitDate(7, from);
        expect(from.getTime()).toBe(snapshot);
    });
});

describe('computeWeekFromDueDate', () => {
    // Built from local Y/M/D directly, NOT via toISOString(): round-tripping a
    // local midnight through UTC can land on the wrong calendar day depending
    // on the runner's timezone, which would silently shift every case below by
    // a day.
    const isoDaysFromNow = (days: number) => {
        const d = new Date();
        d.setDate(d.getDate() + days);
        const y = d.getFullYear();
        const m = String(d.getMonth() + 1).padStart(2, '0');
        const day = String(d.getDate()).padStart(2, '0');
        return `${y}-${m}-${day}`;
    };

    test('a due date 12 weeks out reads as week 28', () => {
        expect(computeWeekFromDueDate(isoDaysFromNow(84))).toBe(28);
    });

    test('a due date today reads as week 40', () => {
        expect(computeWeekFromDueDate(isoDaysFromNow(0))).toBe(40);
    });

    test('clamps to the funnel\'s supported range, matching the server', () => {
        expect(computeWeekFromDueDate(isoDaysFromNow(500))).toBe(4);
        expect(computeWeekFromDueDate(isoDaysFromNow(-500))).toBe(42);
    });

    test('returns null for empty or unparseable input, never a stale number', () => {
        expect(computeWeekFromDueDate('')).toBeNull();
        expect(computeWeekFromDueDate(undefined)).toBeNull();
        expect(computeWeekFromDueDate('not-a-date')).toBeNull();
    });
});

describe('weekly vs monthly wording', () => {
    test('only "weekly" reads as weekly; old funnels with no interval stay monthly', async () => {
        const { periodVars, perPeriod } = await import('../lib/funnelCopy');
        expect(periodVars('weekly')).toEqual({ period: 'week', per_period: '/week', period_adj: 'weekly' });
        expect(periodVars('monthly')).toEqual({ period: 'month', per_period: '/month', period_adj: 'monthly' });
        expect(periodVars(undefined)).toEqual({ period: 'month', per_period: '/month', period_adj: 'monthly' });
        expect(perPeriod('daily')).toBe('/month');
    });

    test('the migrated copy reads correctly for a weekly funnel', async () => {
        const { periodVars } = await import('../lib/funnelCopy');
        const vars = { recurring_amount: '₹99', mandate_max: '₹99', first_debit_day: 8, start_date: '7 Dec', ...periodVars('weekly') };
        expect(interpolate('Then {{recurring_amount}}{{per_period}} from day {{first_debit_day}}.', vars)).toBe('Then ₹99/week from day 8.');
        expect(interpolate('up to {{mandate_max}} a {{period}}, starting {{start_date}}', vars)).toBe('up to ₹99 a week, starting 7 Dec');
        expect(interpolate('debited and then every {{period}}.', vars)).toBe('debited and then every week.');
        expect(interpolate('the {{recurring_amount}} {{period_adj}} plan', vars)).toBe('the ₹99 weekly plan');
    });
});
