/**
 * Single source of truth for "is this enrollment expired, from the student's
 * point of view?" — the exact decision the dashboard, My Courses list and
 * course-content page use to decide whether to show a course as expired.
 *
 * Rules:
 *  - A free trial is 'unpaid' by design, so it expires ONLY when its date passes.
 *  - A paid (non-trial) enrollment is expired if it is inactive/unpaid OR its
 *    expire_date has passed.
 *  - Comparison is date-only (time-of-day ignored), so a course is valid through
 *    the whole of its expiry day.
 *  - The expiry day is evaluated in IST for every viewer. expire_date is stored as
 *    a single UTC instant (midnight UTC), so reading it with the browser's LOCAL
 *    calendar getters made the course expire a day early for users west of UTC
 *    (e.g. the Americas). Anchoring both dates to their IST calendar day makes the
 *    result identical worldwide and consistent with the (IST-pinned) server.
 *
 * Keep this pure (no React / DOM) so it stays unit-testable.
 */
export interface EnrollmentExpiryInput {
    expire_date?: string | Date | null;
    is_trial?: boolean;
    status?: string | null;
    payment_status?: string | null;
}

export interface EnrollmentExpiryResult {
    isExpired: boolean;
    /** Whole days until expiry: >0 valid, 0 expires today, <0 past (also isExpired). null when no expire_date. */
    daysUntilExpiry: number | null;
    /** Valid but expires within the next 7 days. */
    isExpiringSoon: boolean;
}

const MS_PER_DAY = 1000 * 60 * 60 * 24;

/**
 * Anchor a date's IST calendar day to a fixed UTC-midnight timestamp. Because the
 * IST calendar day is derived via the Asia/Kolkata timezone (not the browser's
 * local zone) and then re-expressed as Date.UTC, the result is identical for every
 * viewer, and day-differences are exact.
 */
const istDayStartUTC = (date: Date): number => {
    const year = parseInt(date.toLocaleString('en-US', { timeZone: 'Asia/Kolkata', year: 'numeric' }));
    const month = parseInt(date.toLocaleString('en-US', { timeZone: 'Asia/Kolkata', month: 'numeric' }));
    const day = parseInt(date.toLocaleString('en-US', { timeZone: 'Asia/Kolkata', day: 'numeric' }));
    return Date.UTC(year, month - 1, day);
};

export function computeEnrollmentExpiry(
    enrollment: EnrollmentExpiryInput,
    now: Date = new Date(),
): EnrollmentExpiryResult {
    let isExpired = false;
    let daysUntilExpiry: number | null = null;

    const computeDateExpiry = () => {
        if (enrollment.expire_date) {
            // Compare IST calendar days so the expiry day is the same for every
            // viewer (India, USA, ...) and matches the IST-pinned server.
            const expireDayMs = istDayStartUTC(new Date(enrollment.expire_date));
            const todayMs = istDayStartUTC(now);
            isExpired = expireDayMs < todayMs;
            daysUntilExpiry = Math.round((expireDayMs - todayMs) / MS_PER_DAY);
        }
    };

    if (enrollment.is_trial) {
        // A free trial is 'unpaid' by design — it expires only when its window passes.
        computeDateExpiry();
    } else if (enrollment.status === 'inactive' || enrollment.payment_status === 'unpaid') {
        isExpired = true;
    } else {
        computeDateExpiry();
    }

    const isExpiringSoon =
        !isExpired && daysUntilExpiry !== null && daysUntilExpiry >= 0 && daysUntilExpiry <= 7;

    return { isExpired, daysUntilExpiry, isExpiringSoon };
}
