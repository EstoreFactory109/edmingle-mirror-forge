import { describe, test, expect } from 'vitest';
import { FUNNEL_COUNTRY_DIGITS, isValidFunnelPhone } from '@/services/Funnel/funnelCountryCodes';

describe('isValidFunnelPhone', () => {
    test('India requires exactly 10 digits starting 6-9', () => {
        expect(isValidFunnelPhone('91', '9876543210')).toBe(true);
        expect(isValidFunnelPhone('91', '5876543210')).toBe(false); // leading 5
        expect(isValidFunnelPhone('91', '987654321')).toBe(false);  // 9 digits
        expect(isValidFunnelPhone('91', '98765432101')).toBe(false); // 11 digits
    });

    test('every other listed country is digit-count only, exact', () => {
        for (const [code, digits] of Object.entries(FUNNEL_COUNTRY_DIGITS)) {
            if (code === '91') continue;
            const ok = '5'.repeat(digits); // no leading-digit rule to satisfy
            expect(isValidFunnelPhone(code, ok)).toBe(true);
            expect(isValidFunnelPhone(code, ok.slice(1))).toBe(false); // one short
            expect(isValidFunnelPhone(code, `${ok}9`)).toBe(false);    // one long
        }
    });

    test('rejects a dial code that is not in the list, regardless of length', () => {
        expect(isValidFunnelPhone('999', '123456789')).toBe(false);
        expect(isValidFunnelPhone('', '9876543210')).toBe(false);
    });
});
