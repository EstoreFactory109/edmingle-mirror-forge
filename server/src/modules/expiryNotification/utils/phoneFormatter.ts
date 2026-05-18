import { EXPIRY_NOTIFICATION_CONSTANTS } from '../constants/expiryNotification.constants';

export interface PhoneFormatResult {
    formatted: string | null;
    reason?: string;
}

export function formatPhoneNumber(
    raw: string | null | undefined,
    defaultCountryCode: string = EXPIRY_NOTIFICATION_CONSTANTS.DEFAULT_COUNTRY_CODE,
    localLength: number = EXPIRY_NOTIFICATION_CONSTANTS.LOCAL_NUMBER_LENGTH
): PhoneFormatResult {
    if (raw === null || raw === undefined) {
        return { formatted: null, reason: 'phone_missing' };
    }
    const stripped = String(raw).replace(/[\s\-()+ ]/g, '');
    if (stripped.length === 0) return { formatted: null, reason: 'phone_empty' };
    if (!/^\d+$/.test(stripped)) return { formatted: null, reason: 'phone_non_numeric' };

    let candidate = stripped;
    if (candidate.length === localLength) {
        candidate = `${defaultCountryCode}${candidate}`;
    }
    if (candidate.length < 10 || candidate.length > 15) {
        return { formatted: null, reason: 'phone_invalid_length' };
    }
    return { formatted: candidate };
}
