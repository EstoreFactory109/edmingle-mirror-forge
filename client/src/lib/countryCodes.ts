/**
 * Dial codes offered on the funnel's phone fields, each with a FIXED national
 * mobile-number length.
 *
 * Deliberately curated, not exhaustive: several countries (Germany, Malaysia,
 * New Zealand...) have mobile numbers that vary in length, which breaks the
 * "not less, not more" promise this list exists to keep. Only countries with
 * one unambiguous digit count are included. India is first and is the default,
 * since that is who this product is built for; the rest are the common NRI /
 * Gulf / Western destinations for the same audience.
 *
 * This list is duplicated on the server (funnelRegister.repository.ts) rather
 * than shared, because the client and server are separate runtimes with no
 * shared package in this repo. Keep the two in sync.
 */

export interface CountryCode {
    /** Dial code, no "+". */
    code: string;
    /** ISO 3166-1 alpha-2, for the flag emoji and as a stable React key. */
    iso: string;
    name: string;
    /** Exact national mobile-number length for this country. */
    digits: number;
}

export const COUNTRY_CODES: CountryCode[] = [
    { code: '91', iso: 'IN', name: 'India', digits: 10 },
    { code: '1', iso: 'US', name: 'USA / Canada', digits: 10 },
    { code: '44', iso: 'GB', name: 'United Kingdom', digits: 10 },
    { code: '971', iso: 'AE', name: 'UAE', digits: 9 },
    { code: '966', iso: 'SA', name: 'Saudi Arabia', digits: 9 },
    { code: '974', iso: 'QA', name: 'Qatar', digits: 8 },
    { code: '965', iso: 'KW', name: 'Kuwait', digits: 8 },
    { code: '973', iso: 'BH', name: 'Bahrain', digits: 8 },
    { code: '968', iso: 'OM', name: 'Oman', digits: 8 },
    { code: '65', iso: 'SG', name: 'Singapore', digits: 8 },
    { code: '61', iso: 'AU', name: 'Australia', digits: 9 },
    { code: '977', iso: 'NP', name: 'Nepal', digits: 10 },
    { code: '880', iso: 'BD', name: 'Bangladesh', digits: 10 },
    { code: '94', iso: 'LK', name: 'Sri Lanka', digits: 9 },
    { code: '852', iso: 'HK', name: 'Hong Kong', digits: 8 },
    { code: '27', iso: 'ZA', name: 'South Africa', digits: 9 },
];

export const DEFAULT_COUNTRY_CODE = COUNTRY_CODES[0]; // India

export function countryByCode(code: string): CountryCode {
    return COUNTRY_CODES.find((c) => c.code === code) ?? DEFAULT_COUNTRY_CODE;
}

/** ISO alpha-2 -> flag emoji, via regional indicator symbols. */
export function flagEmoji(iso: string): string {
    return iso
        .toUpperCase()
        .replace(/./g, (ch) => String.fromCodePoint(127397 + ch.charCodeAt(0)));
}

/**
 * Whether `digits` is a complete, correctly-shaped mobile number for
 * `countryCode`. India additionally requires a 6-9 leading digit, the one
 * extra check the product already had and that is cheap to keep; every other
 * country is digit-count only, which is what the dropdown itself promises.
 */
/**
 * "919876543210" -> { countryCode: '91', phone: '9876543210' }.
 *
 * Stored numbers are dial code + national digits with nothing separating
 * them, so the split is ambiguous in principle: '1' and '91' are both real
 * dial codes. Resolved by preferring the LONGEST dial code whose remainder is
 * exactly the right national length for that country — which is unambiguous
 * for every entry in the list above. Falls back to India, the default, so a
 * malformed stored value still lands somewhere editable rather than blank.
 */
export function splitDialCode(fullDigits: string | null | undefined): { countryCode: string; phone: string } {
    const digits = (fullDigits ?? '').replace(/\D/g, '');
    if (!digits) return { countryCode: DEFAULT_COUNTRY_CODE.code, phone: '' };

    const match = [...COUNTRY_CODES]
        .sort((a, b) => b.code.length - a.code.length)
        .find((c) => digits.startsWith(c.code) && digits.length - c.code.length === c.digits);

    if (match) return { countryCode: match.code, phone: digits.slice(match.code.length) };
    // Unrecognised shape: show the last 10 under the default so it can be corrected.
    return { countryCode: DEFAULT_COUNTRY_CODE.code, phone: digits.slice(-DEFAULT_COUNTRY_CODE.digits) };
}

export function isValidNationalNumber(countryCode: string, digits: string): boolean {
    const country = countryByCode(countryCode);
    if (digits.length !== country.digits) return false;
    if (country.code === '91') return /^[6-9]\d{9}$/.test(digits);
    return true;
}
