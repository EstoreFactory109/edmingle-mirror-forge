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

export function computeEnrollmentExpiry(
    enrollment: EnrollmentExpiryInput,
    now: Date = new Date(),
): EnrollmentExpiryResult {
    let isExpired = false;
    let daysUntilExpiry: number | null = null;

    const computeDateExpiry = () => {
        if (enrollment.expire_date) {
            const expireDate = new Date(enrollment.expire_date);
            const expireDateOnly = new Date(expireDate.getFullYear(), expireDate.getMonth(), expireDate.getDate());
            const todayOnly = new Date(now.getFullYear(), now.getMonth(), now.getDate());
            isExpired = expireDateOnly < todayOnly;
            daysUntilExpiry = Math.round((expireDateOnly.getTime() - todayOnly.getTime()) / MS_PER_DAY);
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
