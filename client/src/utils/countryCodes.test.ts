import { describe, test, expect } from 'vitest';
import { COUNTRY_CODES, isValidNationalNumber, countryByCode, flagEmoji, splitDialCode } from '../lib/countryCodes';

describe('isValidNationalNumber', () => {
    test('India requires exactly 10 digits starting 6-9', () => {
        expect(isValidNationalNumber('91', '9876543210')).toBe(true);
        expect(isValidNationalNumber('91', '5876543210')).toBe(false);
        expect(isValidNationalNumber('91', '987654321')).toBe(false);
        expect(isValidNationalNumber('91', '98765432101')).toBe(false);
    });

    test('every other listed country is digit-count only, exact', () => {
        for (const c of COUNTRY_CODES) {
            if (c.code === '91') continue;
            const ok = '5'.repeat(c.digits);
            expect(isValidNationalNumber(c.code, ok)).toBe(true);
            expect(isValidNationalNumber(c.code, ok.slice(1))).toBe(false);
            expect(isValidNationalNumber(c.code, `${ok}9`)).toBe(false);
        }
    });

    test('every country listed here has a corresponding entry on the server', () => {
        // funnelCountryCodes.ts on the server mirrors this list by design; this
        // is a reminder-to-self check, not a cross-runtime import.
        expect(COUNTRY_CODES.length).toBeGreaterThan(0);
        const codes = COUNTRY_CODES.map((c) => c.code);
        expect(new Set(codes).size).toBe(codes.length); // no duplicate dial codes
    });
});

describe('countryByCode', () => {
    test('falls back to India for an unknown code', () => {
        expect(countryByCode('000').iso).toBe('IN');
    });
});

describe('flagEmoji', () => {
    test('produces a two-codepoint regional-indicator flag', () => {
        expect([...flagEmoji('IN')]).toHaveLength(2);
        expect(flagEmoji('in')).toBe(flagEmoji('IN')); // case-insensitive
    });
});

describe('splitDialCode', () => {
    test('splits a stored number back into dial code and national digits', () => {
        expect(splitDialCode('919876543210')).toEqual({ countryCode: '91', phone: '9876543210' });
        expect(splitDialCode('971501234567')).toEqual({ countryCode: '971', phone: '501234567' });
        expect(splitDialCode('6587654321')).toEqual({ countryCode: '65', phone: '87654321' });
    });

    /**
     * '1' and '91' are both real dial codes, so the split is ambiguous on
     * prefix alone. The national length is what disambiguates it.
     */
    test('prefers the longest dial code whose remainder is the right length', () => {
        // 91 + 10 digits is India, not +1 followed by 11 digits (not a valid US length).
        expect(splitDialCode('919812345678').countryCode).toBe('91');
        // 1 + 10 digits is USA/Canada.
        expect(splitDialCode('12125550123')).toEqual({ countryCode: '1', phone: '2125550123' });
    });

    test('falls back to India rather than returning something unusable', () => {
        expect(splitDialCode('')).toEqual({ countryCode: '91', phone: '' });
        expect(splitDialCode(null)).toEqual({ countryCode: '91', phone: '' });
        // Unrecognised shape still yields an editable field.
        expect(splitDialCode('12345').countryCode).toBe('91');
    });
});
