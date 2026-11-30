/**
 * How often a funnel mandate debits: weekly or monthly.
 *
 * One reader for the whole codebase so "what does this subscription bill
 * every…" has a single answer. Anything missing or unrecognised is MONTHLY:
 * every funnel and every mandate created before weekly billing existed has no
 * interval stored, and they must keep behaving exactly as they always have.
 */

export type BillingInterval = 'weekly' | 'monthly';

export const normalizeBillingInterval = (value: unknown): BillingInterval =>
    value === 'weekly' ? 'weekly' : 'monthly';

/** "week" / "month", for "per {{period}}", "every {{period}}". */
export const periodWord = (interval: unknown): string =>
    normalizeBillingInterval(interval) === 'weekly' ? 'week' : 'month';

/** "/week" / "/month", for "₹99/week". */
export const perPeriod = (interval: unknown): string => `/${periodWord(interval)}`;

/** "weekly" / "monthly", for labels and Razorpay plan names. */
export const periodAdjective = (interval: unknown): string => normalizeBillingInterval(interval);
