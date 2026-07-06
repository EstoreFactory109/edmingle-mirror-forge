/**
 * Pure recurrence logic for permanent (recurring) extra classes.
 *
 * A permanent class TEMPLATE stores a recurrence rule; this module turns that rule
 * into the concrete timings that should occur on a given calendar date. It is kept
 * free of Mongoose/cron so it can be unit-tested directly.
 *
 * All date math uses the Date's local fields — the caller is responsible for passing
 * dates on the same clock the rest of the extra-class automation uses (IST host).
 */

import { ExtraClassRecurrenceRule, IExtraClassRecurrence, IExtraClassTiming } from "@/Types/Models.Types";

export const RECURRENCE_RULES: ExtraClassRecurrenceRule[] = [
    'WEEKLY_ALL', 'WEEKLY_ALTERNATE', 'WEEKLY_PER_DAY',
    'MONTHLY_ALL', 'MONTHLY_ALTERNATE', 'MONTHLY_PER_DAY',
];

const HHMM = /^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/;

/** Midnight (local) at the start of the given date. */
export const startOfDay = (d: Date): Date =>
    new Date(d.getFullYear(), d.getMonth(), d.getDate());

/** Format an "HH:MM" (24-hour) string as 12-hour with AM/PM, e.g. "19:00" -> "7:00 PM". */
export const formatTime12h = (hhmm: string): string => {
    const [h, m] = hhmm.split(':').map(Number);
    const ampm = h >= 12 ? 'PM' : 'AM';
    const hour12 = h % 12 || 12;
    return `${hour12}:${String(m).padStart(2, '0')} ${ampm}`;
};

/** Subtract `hours` from an "HH:MM" (24-hour) string, wrapping within a day. e.g. "10:00" - 2 -> "08:00". */
export const subtractHours = (hhmm: string, hours: number): string => {
    const [h, m] = hhmm.split(':').map(Number);
    let mins = h * 60 + m - hours * 60;
    mins = ((mins % 1440) + 1440) % 1440; // wrap into [0, 1440)
    return `${String(Math.floor(mins / 60)).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`;
};

const WEEKDAY_FULL = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
/** Capitalized weekday name for a date, e.g. "Saturday". */
export const weekdayName = (d: Date): string => WEEKDAY_FULL[d.getDay()];

/** Sunday 00:00 (local) of the week containing `d`. */
export const startOfWeek = (d: Date): Date => {
    const s = startOfDay(d);
    s.setDate(s.getDate() - s.getDay());
    return s;
};

const MS_PER_WEEK = 7 * 24 * 60 * 60 * 1000;

/** Whole weeks between two dates' week-starts (can be negative). */
export const weekIndex = (anchor: Date, date: Date): number =>
    Math.round((startOfWeek(date).getTime() - startOfWeek(anchor).getTime()) / MS_PER_WEEK);

/** Whole calendar months between anchor and date (can be negative). */
export const monthIndex = (anchor: Date, date: Date): number =>
    (date.getFullYear() - anchor.getFullYear()) * 12 + (date.getMonth() - anchor.getMonth());

const mod2 = (n: number): 0 | 1 => (((n % 2) + 2) % 2) as 0 | 1;

/** The first occurrence of any weekday within a calendar month always has day-of-month 1–7. */
const isFirstWeekdayOfMonth = (date: Date): boolean => date.getDate() <= 7;

/** Is this combination rule valid for the given day/timing counts? */
export const isRuleApplicable = (
    rule: ExtraClassRecurrenceRule,
    numDays: number,
    numTimings: number,
): boolean => {
    if (!RECURRENCE_RULES.includes(rule)) return false;
    const distribution = rule.replace(/^WEEKLY_|^MONTHLY_/, '');
    if (distribution === 'ALTERNATE') return numTimings === 2;
    if (distribution === 'PER_DAY') return numDays === 2 && numTimings === 2;
    return true; // *_ALL always applicable
};

/**
 * Which timings should occur on `date` for this recurrence rule.
 * Returns [] when the date isn't a scheduled occurrence (wrong weekday, or a
 * monthly rule on a non-first-weekday date, or an alternating week/month that
 * isn't this timing's turn).
 */
export const computeTimingsForDate = (
    recurrence: IExtraClassRecurrence,
    date: Date,
): IExtraClassTiming[] => {
    const { days, timings, rule, anchor_date } = recurrence;
    if (!days || !timings || timings.length === 0) return [];

    const dow = date.getDay();
    if (!days.includes(dow)) return [];

    const isMonthly = rule.startsWith('MONTHLY');
    if (isMonthly && !isFirstWeekdayOfMonth(date)) return [];

    const distribution = rule.replace(/^WEEKLY_|^MONTHLY_/, '');
    const anchor = new Date(anchor_date);

    switch (distribution) {
        case 'ALL':
            return [...timings];

        case 'ALTERNATE': {
            if (timings.length < 2) return [...timings]; // defensive: behaves like ALL
            const idx = mod2(isMonthly ? monthIndex(anchor, date) : weekIndex(anchor, date));
            return [timings[idx]];
        }

        case 'PER_DAY': {
            const sortedDays = [...days].sort((a, b) => a - b);
            const dayPos = sortedDays.indexOf(dow);
            if (dayPos < 0 || dayPos >= timings.length) return [];
            return [timings[dayPos]];
        }

        default:
            return [];
    }
};

/**
 * Validate a recurrence payload from the client. Returns an error string, or null if valid.
 */
export const validateRecurrence = (recurrence: any): string | null => {
    if (!recurrence || typeof recurrence !== 'object') return "recurrence is required for a permanent class";

    const { days, timings, rule } = recurrence;

    if (!Array.isArray(days) || days.length < 1 || days.length > 7) {
        return "recurrence.days must contain 1 to 7 weekdays";
    }
    const uniqueDays = new Set<number>();
    for (const d of days) {
        if (!Number.isInteger(d) || d < 0 || d > 6) return "recurrence.days values must be integers 0-6";
        if (uniqueDays.has(d)) return "recurrence.days must not contain duplicates";
        uniqueDays.add(d);
    }

    if (!Array.isArray(timings) || timings.length < 1 || timings.length > 2) {
        return "recurrence.timings must contain 1 or 2 timings";
    }
    for (const t of timings) {
        if (!t || !HHMM.test(t.start_time) || !HHMM.test(t.end_time)) {
            return "each timing must have start_time and end_time in HH:MM (24-hour) format";
        }
        const [sh, sm] = t.start_time.split(':').map(Number);
        const [eh, em] = t.end_time.split(':').map(Number);
        if (eh * 60 + em <= sh * 60 + sm) return "each timing's end_time must be after its start_time";
    }

    if (!RECURRENCE_RULES.includes(rule)) return "recurrence.rule is invalid";
    if (!isRuleApplicable(rule, days.length, timings.length)) {
        return `recurrence.rule '${rule}' is not applicable to ${days.length} day(s) and ${timings.length} timing(s)`;
    }

    return null;
};
