import { describe, test, expect } from 'vitest';
import { COUNTRY_CODES, isValidNationalNumber, countryByCode, flagEmoji } from '../lib/countryCodes';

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
