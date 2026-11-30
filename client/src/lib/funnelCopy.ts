/**
 * Copy helpers for the funnel template.
 *
 * Funnel copy stores {{templates}} rather than baked-in numbers, because the
 * price appears in the offer block, the order rows, the mandate facts, the
 * sticky bar, the consent text AND the FAQ. When those were six separate
 * literals they drifted apart the moment anyone edited one. Interpolating from a
 * single offer makes that impossible by construction.
 */

/** The complete set of variables copy may reference. */
export interface FunnelCopyVars {
    first_amount?: string;
    recurring_amount?: string;
    mandate_max?: string;
    first_period_days?: string | number;
    first_debit_day?: string | number;
    start_date?: string;
    name?: string;
    week?: string | number;
    remaining?: string | number;
    batch_time?: string;
    n?: string | number;
    total?: string | number;
    count?: string | number;
    /** "week" / "month": how often the recurring amount is debited. */
    period?: string;
    /** "/week" / "/month". */
    per_period?: string;
    /** "weekly" / "monthly". */
    period_adj?: string;
}

/**
 * How often the plan debits. Anything that is not 'weekly' reads as monthly,
 * because every funnel created before weekly billing existed is monthly.
 */
export type BillingInterval = 'weekly' | 'monthly';
export const normalizeInterval = (interval: unknown): BillingInterval =>
    interval === 'weekly' ? 'weekly' : 'monthly';
/** "week" / "month" */
export const periodWord = (interval: unknown): string =>
    normalizeInterval(interval) === 'weekly' ? 'week' : 'month';
/** "/week" / "/month" */
export const perPeriod = (interval: unknown): string => `/${periodWord(interval)}`;
/** "weekly" / "monthly" */
export const periodAdjective = (interval: unknown): string => normalizeInterval(interval);

/** The three period variables copy may use, for one interval. */
export const periodVars = (interval: unknown) => ({
    period: periodWord(interval),
    per_period: perPeriod(interval),
    period_adj: periodAdjective(interval),
});

const TEMPLATE_RE = /\{\{\s*([a-z_][a-z0-9_]*)\s*\}\}/gi;

/**
 * Paise -> "₹899" / "₹1,500".
 *
 * Indian digit grouping (1,50,000 rather than 150,000) via en-IN, and no decimal
 * places: every amount in this product is whole rupees, and "₹899.00" on a
 * landing page reads like a bug.
 */
export function formatINR(paise: number | null | undefined): string {
    const value = Math.round(Number(paise ?? 0)) / 100;
    if (!Number.isFinite(value)) return '₹0';
    return `₹${value.toLocaleString('en-IN', { maximumFractionDigits: 0, minimumFractionDigits: 0 })}`;
}

/**
 * Fills {{vars}} in a copy string.
 *
 * An unknown or missing variable renders as an empty string, never as a literal
 * "{{foo}}" — a visible template placeholder on a page we are buying traffic for
 * is worse than a slightly awkward sentence. In dev it also warns, so the typo
 * gets fixed rather than shipped.
 */
export function interpolate(template: string | undefined | null, vars: FunnelCopyVars): string {
    if (!template) return '';
    return template.replace(TEMPLATE_RE, (_match, key: string) => {
        const value = (vars as Record<string, unknown>)[key];
        if (value === undefined || value === null || value === '') {
            if (import.meta.env.DEV && !(key in vars)) {
                console.warn(`[funnel] copy references unknown variable {{${key}}}`);
            }
            return '';
        }
        return String(value);
    });
}

/** "06:30" -> "6:30 AM". Mirrors the server's to12h so labels never disagree. */
export function to12h(hhmm: string | null | undefined): string {
    const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(hhmm || '');
    if (!m) return hhmm || '';
    const h24 = Number(m[1]);
    const suffix = h24 < 12 ? 'AM' : 'PM';
    const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
    return `${h12}:${m[2]} ${suffix}`;
}

/**
 * A batch label without any trailing "IST", so the funnel can render the zone
 * itself: "7:00 AM IST" -> "7:00 AM", "7:00 AM" -> "7:00 AM".
 *
 * Stored labels are bare today, but an admin could type the suffix in; stripping
 * it here means the batch buttons never show "IST IST". The {{batch_time}} copy
 * variable is NOT routed through this — seeded copy already writes
 * "{{batch_time}} IST" around the bare label.
 */
export function bareBatchTime(label: string): string {
    return label.trim().replace(/\s*\bIST$/i, '');
}

const DAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** 0-6 (0 = Sunday) -> "Sun".."Sat", matching BatchSchedule's convention. */
export function dayLabel(dayOfWeek: number): string {
    return DAY_LABELS[dayOfWeek] ?? '';
}

/**
 * The date of the first recurring debit, formatted the way the copy expects
 * ("16 September").
 *
 * Derived from the offer's first_period_days rather than a hardcoded +7, and
 * always from the same source as the mandate itself, so the date the visitor
 * consents to matches the date Razorpay will actually charge.
 */
export function firstDebitDate(firstPeriodDays: number, from: Date = new Date()): Date {
    const d = new Date(from.getTime());
    d.setDate(d.getDate() + Math.max(0, Math.round(firstPeriodDays)));
    return d;
}

export function formatDebitDate(date: Date): string {
    return date.toLocaleDateString('en-IN', { day: 'numeric', month: 'long' });
}

/**
 * "2026-04-12" -> 27 (weeks pregnant), or null while the field is empty/unparseable.
 *
 * Mirrors the design's own arithmetic exactly, so the number shown on the quiz
 * never disagrees with the date the visitor actually typed: an expecting mother
 * self-reporting a slider position is a guess, but a due date from her doctor is
 * the real number, and the funnel should show the number it derives from that.
 * Clamped to [4, 42] because the rest of the funnel (batch week-one, the module
 * bands, the countdown) is built for that range.
 */
export function computeWeekFromDueDate(dueDateStr: string | null | undefined): number | null {
    if (!dueDateStr) return null;
    const due = new Date(`${dueDateStr}T00:00:00`);
    if (Number.isNaN(due.getTime())) return null;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const daysUntilDue = Math.round((due.getTime() - today.getTime()) / 86400000);
    const week = Math.round(40 - daysUntilDue / 7);
    return Math.max(4, Math.min(42, week));
}
