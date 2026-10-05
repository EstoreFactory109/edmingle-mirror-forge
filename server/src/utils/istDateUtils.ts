/**
 * IST (Indian Standard Time) date utilities for material schedule visibility.
 * All schedule/display dates are interpreted in IST so that visibility flips
 * at IST midnight regardless of the server's or the user's local timezone.
 */

const IST_TIMEZONE = 'Asia/Kolkata';

/**
 * Get the calendar date components (in IST) of a Date object
 */
export const getISTDateParts = (date: Date): { year: number; month: number; day: number } => {
    return {
        year: parseInt(date.toLocaleString('en-US', { timeZone: IST_TIMEZONE, year: 'numeric' })),
        month: parseInt(date.toLocaleString('en-US', { timeZone: IST_TIMEZONE, month: 'numeric' })), // 1-indexed
        day: parseInt(date.toLocaleString('en-US', { timeZone: IST_TIMEZONE, day: 'numeric' }))
    };
};

/**
 * Comparable number (YYYYMMDD) of a date's calendar day in IST
 */
export const getISTDateNumber = (date: Date): number => {
    const { year, month, day } = getISTDateParts(date);
    return year * 10000 + month * 100 + day;
};

/**
 * True when the schedule date's IST calendar day is today or earlier (in IST).
 * Invalid dates are treated as NOT arrived (material stays hidden).
 */
export const hasScheduleDateArrived = (scheduleDate: Date | string, now: Date = new Date()): boolean => {
    const parsed = scheduleDate instanceof Date ? scheduleDate : new Date(scheduleDate);
    if (isNaN(parsed.getTime())) return false;
    return getISTDateNumber(parsed) <= getISTDateNumber(now);
};

/**
 * How long a scheduled (fixed-date) material stays visible after it unlocks.
 * E.g. scheduled June 3 -> visible June 3 00:00 IST through June 5 00:00 IST
 * (i.e. shown on June 3 and June 4, gone at the midnight that starts June 5).
 */
export const SCHEDULE_VISIBILITY_WINDOW_HOURS = 48;

/**
 * True when `now` is inside the schedule date's visibility window:
 * from IST midnight of the scheduled day until SCHEDULE_VISIBILITY_WINDOW_HOURS
 * later (also IST midnight, since IST has no DST).
 * Invalid dates are treated as NOT active (material stays hidden).
 *
 * Used for fixed-date video schedules only - monthly per-student schedules
 * intentionally stay visible once unlocked (see hasScheduleDateArrived).
 */
export const isScheduleDateActive = (scheduleDate: Date | string, now: Date = new Date()): boolean => {
    const parsed = scheduleDate instanceof Date ? scheduleDate : new Date(scheduleDate);
    if (isNaN(parsed.getTime())) return false;
    const startMs = toISTMidnight(parsed).getTime();
    const endMs = startMs + SCHEDULE_VISIBILITY_WINDOW_HOURS * 60 * 60 * 1000;
    const nowMs = now.getTime();
    return nowMs >= startMs && nowMs < endMs;
};

/**
 * Minutes elapsed since IST midnight (0-1439).
 *
 * Use this instead of Date#getHours() for any "has this time of day arrived"
 * check: getHours() is only correct while the process happens to run with
 * TZ=Asia/Kolkata, so it fails silently on a UTC host.
 */
export const getISTMinutesOfDay = (date: Date = new Date()): number => {
    const parts = date.toLocaleString('en-GB', {
        timeZone: IST_TIMEZONE,
        hour: '2-digit',
        minute: '2-digit',
        hour12: false
    });
    const [hours, minutes] = parts.split(':').map((part) => parseInt(part, 10));
    if (isNaN(hours) || isNaN(minutes)) return 0;
    return hours * 60 + minutes;
};

/** IST weekday as BatchSchedule.day_of_week counts it: 0 = Sunday … 6 = Saturday. */
export const getISTDayOfWeek = (date: Date = new Date()): number => {
    // IST is a fixed +05:30 with no DST, so shifting and reading UTC is exact.
    return new Date(date.getTime() + (5 * 60 + 30) * 60 * 1000).getUTCDay();
};

/**
 * Valid weekday names for day-wise schedules (lowercase)
 */
export const WEEKDAY_NAMES = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'] as const;

/**
 * Lowercase weekday name (e.g. 'monday') of a date's calendar day in IST
 */
export const getISTDayName = (date: Date): string => {
    return date.toLocaleString('en-US', { timeZone: IST_TIMEZONE, weekday: 'long' }).toLowerCase();
};

/**
 * True when `now` falls on one of the scheduled IST weekdays.
 * A day-wise material is visible from IST midnight of a matching weekday until
 * the next IST midnight (i.e. only on that day), every week.
 * Empty/invalid day lists are treated as NOT active (material stays hidden).
 */
export const isDayScheduleActive = (scheduleDays: string[] | undefined | null, now: Date = new Date()): boolean => {
    if (!Array.isArray(scheduleDays) || scheduleDays.length === 0) return false;
    const todayName = getISTDayName(now);
    return scheduleDays.some((day) => typeof day === 'string' && day.toLowerCase() === todayName);
};

/**
 * Normalize a schedule_days input: keep only valid weekday names, lowercased
 * and deduplicated. Returns [] for anything invalid.
 */
export const sanitizeScheduleDays = (input: unknown): string[] => {
    if (!Array.isArray(input)) return [];
    const cleaned = input
        .filter((day): day is string => typeof day === 'string')
        .map((day) => day.trim().toLowerCase())
        .filter((day) => (WEEKDAY_NAMES as readonly string[]).includes(day));
    return [...new Set(cleaned)];
};

/**
 * Parse a schedule date coming from the client or AI tools.
 * Date-only strings (YYYY-MM-DD) are anchored to IST midnight so the stored
 * value represents the intended calendar day in IST.
 * Returns undefined for missing/invalid input.
 */
export const parseScheduleDate = (input: Date | string | undefined | null): Date | undefined => {
    if (!input) return undefined;
    if (input instanceof Date) return isNaN(input.getTime()) ? undefined : input;
    const trimmed = String(input).trim();
    const isDateOnly = /^\d{4}-\d{2}-\d{2}$/.test(trimmed);
    const parsed = isDateOnly ? new Date(`${trimmed}T00:00:00+05:30`) : new Date(trimmed);
    return isNaN(parsed.getTime()) ? undefined : parsed;
};

/**
 * Date object at IST midnight of the given date's IST calendar day
 */
export const toISTMidnight = (date: Date): Date => {
    const { year, month, day } = getISTDateParts(date);
    return new Date(`${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}T00:00:00+05:30`);
};

/**
 * Add calendar months to a date in IST, clamping the day of month to the
 * target month's length (e.g. Jan 31 + 1 month -> Feb 28/29 instead of
 * rolling over to Mar 2/3). Returns the result at IST midnight.
 */
export const addMonthsIST = (date: Date, months: number): Date => {
    const { year, month, day } = getISTDateParts(date);
    const totalMonths = (month - 1) + months;
    const targetYear = year + Math.floor(totalMonths / 12);
    const targetMonth = ((totalMonths % 12) + 12) % 12; // 0-indexed
    const daysInTargetMonth = new Date(Date.UTC(targetYear, targetMonth + 1, 0)).getUTCDate();
    const targetDay = Math.min(day, daysInTargetMonth);
    return new Date(`${targetYear}-${String(targetMonth + 1).padStart(2, '0')}-${String(targetDay).padStart(2, '0')}T00:00:00+05:30`);
};
