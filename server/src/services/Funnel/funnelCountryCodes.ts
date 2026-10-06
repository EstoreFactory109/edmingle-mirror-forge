/**
 * Server-side mirror of client/src/lib/countryCodes.ts.
 *
 * Duplicated rather than shared: the client and server are separate runtimes
 * with no shared package in this repo. The server's copy is what actually
 * gates registration, so an unrecognised code here is treated as tampering
 * (the dropdown never sends one) rather than an unusual-but-valid input.
 * Keep the two lists in sync.
 */

export const FUNNEL_COUNTRY_DIGITS: Record<string, number> = {
    '91': 10,   // India
    '1': 10,    // USA / Canada
    '44': 10,   // United Kingdom
    '971': 9,   // UAE
    '966': 9,   // Saudi Arabia
    '974': 8,   // Qatar
    '965': 8,   // Kuwait
    '973': 8,   // Bahrain
    '968': 8,   // Oman
    '65': 8,    // Singapore
    '61': 9,    // Australia
    '977': 10,  // Nepal
    '880': 10,  // Bangladesh
    '94': 9,    // Sri Lanka
    '852': 8,   // Hong Kong
    '27': 9,    // South Africa
};

export const DEFAULT_FUNNEL_COUNTRY_CODE = '91';

/**
 * Whether `nationalDigits` is a complete, correctly-shaped mobile number for
 * `countryCode`. Unrecognised codes are always invalid — the dropdown that
 * produces this input only ever sends one of the codes above.
 *
 * India carries the one extra rule the product already had: a genuine mobile
 * number starts 6-9. Every other country is digit-count only.
 */
export function isValidFunnelPhone(countryCode: string, nationalDigits: string): boolean {
    const expected = FUNNEL_COUNTRY_DIGITS[countryCode];
    if (!expected || nationalDigits.length !== expected) return false;
    if (countryCode === '91') return /^[6-9]\d{9}$/.test(nationalDigits);
    return true;
}

/**
 * "+19407580742" -> { cc: '1', national: '9407580742' }, or null when the number
 * carries no recognisable dial code. A bare 10-digit number is never split: it
 * has always meant an Indian number here.
 */
export function splitDialCode(raw: string): { cc: string; national: string } | null {
    const digits = (raw || '').replace(/\D/g, '');
    if (!raw?.includes('+') && digits.length <= 10) return null;
    const code = Object.keys(FUNNEL_COUNTRY_DIGITS)
        .sort((a, b) => b.length - a.length)
        .find((c) => digits.startsWith(c) && digits.length - c.length === FUNNEL_COUNTRY_DIGITS[c]);
    return code ? { cc: code, national: digits.slice(code.length) } : null;
}
