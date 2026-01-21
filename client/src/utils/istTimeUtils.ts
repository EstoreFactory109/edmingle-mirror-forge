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
