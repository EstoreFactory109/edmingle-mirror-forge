/**
 * IST (Indian Standard Time) Timezone Utilities
 * All schedule times are stored in IST, so all calculations must be done in IST
 * to ensure consistency for users across different timezones.
 */

/**
 * Get current time in IST as HH:MM format string
 */
export const getCurrentISTTime = (): string => {
  const now = new Date();
  return now.toLocaleString('en-US', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  });
};

/**
 * Get current day of week in IST (0 = Sunday, 1 = Monday, etc.)
 */
export const getCurrentISTDayOfWeek = (): number => {
  const now = new Date();
  const istDateFormatter = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Kolkata',
    weekday: 'long'
  });
  const weekdayName = istDateFormatter.format(now);
  const weekdays = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  return weekdays.indexOf(weekdayName);
};

/**
 * Get current date components in IST
 */
export const getCurrentISTDateComponents = (): { year: number; month: number; day: number } => {
  const now = new Date();
  return {
    year: parseInt(now.toLocaleString('en-US', { timeZone: 'Asia/Kolkata', year: 'numeric' })),
    month: parseInt(now.toLocaleString('en-US', { timeZone: 'Asia/Kolkata', month: 'numeric' })) - 1, // 0-indexed
    day: parseInt(now.toLocaleString('en-US', { timeZone: 'Asia/Kolkata', day: 'numeric' }))
  };
};

/**
 * Create a Date object representing a specific IST time on a given date
 * @param date - Base date (will use IST date components from this)
 * @param hours - Hours in IST (0-23)
 * @param minutes - Minutes (0-59)
 */
export const createISTDate = (date: Date, hours: number, minutes: number): Date => {
  // Get IST date components from the given date
  const istYear = parseInt(date.toLocaleString('en-US', { timeZone: 'Asia/Kolkata', year: 'numeric' }));
  const istMonth = parseInt(date.toLocaleString('en-US', { timeZone: 'Asia/Kolkata', month: 'numeric' })) - 1; // 0-indexed
  const istDay = parseInt(date.toLocaleString('en-US', { timeZone: 'Asia/Kolkata', day: 'numeric' }));
  
  // Create date string in IST format (IST is UTC+5:30)
  const istDateString = `${istYear}-${String(istMonth + 1).padStart(2, '0')}-${String(istDay).padStart(2, '0')}T${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:00+05:30`;
  return new Date(istDateString);
};

/**
 * Create a Date object representing a specific IST time on a specific day (with day offset)
 * @param baseDate - Base date
 * @param dayOffset - Days to add/subtract (0 = today in IST, 1 = tomorrow in IST, etc.)
 * @param hours - Hours in IST (0-23)
 * @param minutes - Minutes (0-59)
 */
export const createISTDateWithOffset = (baseDate: Date, dayOffset: number, hours: number, minutes: number): Date => {
  // Get IST date components from base date
  const istYear = parseInt(baseDate.toLocaleString('en-US', { timeZone: 'Asia/Kolkata', year: 'numeric' }));
  const istMonth = parseInt(baseDate.toLocaleString('en-US', { timeZone: 'Asia/Kolkata', month: 'numeric' })) - 1;
  const istDay = parseInt(baseDate.toLocaleString('en-US', { timeZone: 'Asia/Kolkata', day: 'numeric' }));
  
  // Create a date object in local timezone with IST date components
  // Then add the day offset
  const tempDate = new Date(istYear, istMonth, istDay + dayOffset);
  
  // Get the resulting date components (handles month/year rollover automatically)
  const targetYear = tempDate.getFullYear();
  const targetMonth = tempDate.getMonth();
  const targetDay = tempDate.getDate();
  
  // Create date string in IST format (IST is UTC+5:30)
  const istDateString = `${targetYear}-${String(targetMonth + 1).padStart(2, '0')}-${String(targetDay).padStart(2, '0')}T${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:00+05:30`;
  return new Date(istDateString);
};

/**
 * Get current Date object representing current time in IST
 */
export const getNowIST = (): Date => {
  const now = new Date();
  const istTime = getCurrentISTTime();
  const [hours, minutes] = istTime.split(':').map(Number);
  return createISTDate(now, hours, minutes);
};

/**
 * Check if a given time (in HH:MM format, IST) has passed today in IST
 */
export const hasISTTimePassedToday = (timeString: string): boolean => {
  const currentISTTime = getCurrentISTTime();
  return timeString <= currentISTTime;
};

/**
 * Comparable number (YYYYMMDD) of a date's calendar day in IST
 */
export const getISTDateNumber = (date: Date): number => {
  const year = parseInt(date.toLocaleString('en-US', { timeZone: 'Asia/Kolkata', year: 'numeric' }));
  const month = parseInt(date.toLocaleString('en-US', { timeZone: 'Asia/Kolkata', month: 'numeric' }));
  const day = parseInt(date.toLocaleString('en-US', { timeZone: 'Asia/Kolkata', day: 'numeric' }));
  return year * 10000 + month * 100 + day;
};

/**
 * True when a schedule/display date's IST calendar day is today or earlier (in IST).
 * Used for material visibility so the unlock moment is IST midnight for every
 * student regardless of their local timezone.
 * Invalid dates are treated as NOT arrived (material stays hidden).
 */
export const hasScheduleDateArrivedIST = (dateInput: Date | string): boolean => {
  const parsed = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (isNaN(parsed.getTime())) return false;
  return getISTDateNumber(parsed) <= getISTDateNumber(new Date());
};

/**
 * How long a scheduled (fixed-date) material stays visible after it unlocks.
 * E.g. scheduled June 3 -> visible June 3 00:00 IST through June 5 00:00 IST
 * (shown on June 3 and June 4, gone at the midnight that starts June 5).
 * Must match SCHEDULE_VISIBILITY_WINDOW_HOURS on the server.
 */
export const SCHEDULE_VISIBILITY_WINDOW_HOURS = 48;

/**
 * IST midnight (as an absolute instant) of the given date's IST calendar day
 */
const getISTMidnightMs = (date: Date): number => {
  const year = parseInt(date.toLocaleString('en-US', { timeZone: 'Asia/Kolkata', year: 'numeric' }));
  const month = parseInt(date.toLocaleString('en-US', { timeZone: 'Asia/Kolkata', month: 'numeric' }));
  const day = parseInt(date.toLocaleString('en-US', { timeZone: 'Asia/Kolkata', day: 'numeric' }));
  return new Date(`${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}T00:00:00+05:30`).getTime();
};

/**
 * True when now is inside the schedule date's visibility window: from IST
 * midnight of the scheduled day until SCHEDULE_VISIBILITY_WINDOW_HOURS later.
 * Used for fixed-date video schedules only - monthly per-student schedules
 * stay visible once unlocked (see hasScheduleDateArrivedIST).
 * Invalid dates are treated as NOT active (material stays hidden).
 */
export const isScheduleDateActiveIST = (dateInput: Date | string): boolean => {
  const parsed = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (isNaN(parsed.getTime())) return false;
  const startMs = getISTMidnightMs(parsed);
  const endMs = startMs + SCHEDULE_VISIBILITY_WINDOW_HOURS * 60 * 60 * 1000;
  const nowMs = Date.now();
  return nowMs >= startMs && nowMs < endMs;
};

export interface DayScheduleRepeat {
  /** Show only every Nth week (1 or missing = every week). */
  weekInterval?: number | null;
  /** Any date inside a week in which the material shows. */
  anchorDate?: Date | string | null;
}

/** Monday-based week number of a date's IST calendar day. Must match getISTWeekIndex on the server. */
export const getISTWeekIndex = (date: Date): number => {
  const part = (opt: Intl.DateTimeFormatOptions) =>
    parseInt(date.toLocaleString('en-US', { timeZone: 'Asia/Kolkata', ...opt }));
  const epochDay = Math.floor(Date.UTC(part({ year: 'numeric' }), part({ month: 'numeric' }) - 1, part({ day: 'numeric' })) / 86400000);
  // 1970-01-01 was a Thursday, so +3 makes weeks start on Monday.
  return Math.floor((epochDay + 3) / 7);
};

/**
 * True when `now` is in one of the weeks an "every N weeks" schedule shows.
 * Interval 1 (or missing), or a missing/invalid anchor, means every week.
 * Must match isScheduleWeekActive on the server.
 */
export const isScheduleWeekActiveIST = (repeat: DayScheduleRepeat | undefined | null, now: Date = new Date()): boolean => {
  const interval = Math.floor(Number(repeat?.weekInterval));
  if (!Number.isFinite(interval) || interval <= 1) return true;
  if (!repeat?.anchorDate) return true;
  const anchor = new Date(repeat.anchorDate);
  if (isNaN(anchor.getTime())) return true;
  const diff = getISTWeekIndex(now) - getISTWeekIndex(anchor);
  return ((diff % interval) + interval) % interval === 0;
};

/**
 * True when today (in IST) is one of the scheduled weekdays (and, for an
 * "every N weeks" schedule, in one of its weeks).
 * A day-wise material is visible from IST midnight of a matching weekday until
 * the next IST midnight (i.e. only on that day), every week or every Nth week.
 * Empty/invalid day lists are treated as NOT active (material stays hidden).
 * Must match isDayScheduleActive on the server.
 */
export const isDayScheduleActiveIST = (
  scheduleDays: string[] | undefined | null,
  repeat?: DayScheduleRepeat | null,
  now: Date = new Date()
): boolean => {
  if (!Array.isArray(scheduleDays) || scheduleDays.length === 0) return false;
  const todayName = now
    .toLocaleString('en-US', { timeZone: 'Asia/Kolkata', weekday: 'long' })
    .toLowerCase();
  if (!scheduleDays.some((day) => typeof day === 'string' && day.toLowerCase() === todayName)) return false;
  return isScheduleWeekActiveIST(repeat, now);
};

/**
 * Format a Date object to display in user's local timezone
 * (Use this for display purposes only, not for calculations)
 */
export const formatDateForDisplay = (date: Date, options?: Intl.DateTimeFormatOptions): string => {
  return date.toLocaleDateString('en-US', options || {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric'
  });
};

/**
 * Format time for display in user's local timezone
 * (Use this for display purposes only, not for calculations)
 */
export const formatTimeForDisplay = (date: Date): string => {
  return date.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true
  });
};
