/**
 * Utility functions for checking automation date/day ranges (Backend)
 */

const daysOfWeek = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

// For 'days'-period automatic suggestions, a material is visible for this many hours
// starting at 00:00 of the chosen start day (recurring weekly), then auto-hidden.
// 96h = 4 full days, e.g. a Thursday start stays visible through all of Sunday
// (ends at Monday 00:00).
export const AUTOMATION_VISIBILITY_HOURS = 96;

/**
 * Check if current day is within the automation day range
 * @param startDay - Start day name (e.g., 'Monday')
 * @param endDay - End day name (e.g., 'Friday')
 * @returns true if current day is within range (inclusive)
 */
export const isCurrentDayInRange = (startDay: string, endDay: string): boolean => {
    const currentDay = new Date().getDay(); // 0 = Sunday, 6 = Saturday
    const currentDayName = daysOfWeek[currentDay];
    
    const startIndex = daysOfWeek.indexOf(startDay);
    const endIndex = daysOfWeek.indexOf(endDay);
    
    if (startIndex === -1 || endIndex === -1) {
        console.log('[isCurrentDayInRange] Invalid day names:', { startDay, endDay, startIndex, endIndex });
        return false;
    }
    
    const currentIndex = daysOfWeek.indexOf(currentDayName);
    
    let result: boolean;
    if (startIndex <= endIndex) {
        // Normal range (e.g., Monday to Friday)
        result = currentIndex >= startIndex && currentIndex <= endIndex;
    } else {
        // Wrapped range (e.g., Thursday to Sunday where Sunday=0, Thursday=4)
        result = currentIndex >= startIndex || currentIndex <= endIndex;
    }
    
    console.log('[isCurrentDayInRange]', {
        startDay,
        endDay,
        currentDayName,
        startIndex,
        endIndex,
        currentIndex,
        isWrappedRange: startIndex > endIndex,
        result
    });
    
    return result;
};

/**
 * Check if current date is within the automation date range
 * @param startDate - Start date
 * @param endDate - End date
 * @returns true if current date is within range (inclusive)
 */
export const isCurrentDateInRange = (startDate: Date | string, endDate: Date | string): boolean => {
    const now = new Date();
    now.setHours(0, 0, 0, 0); // Reset time to start of day
    
    const start = new Date(startDate);
    start.setHours(0, 0, 0, 0);
    
    const end = new Date(endDate);
    end.setHours(23, 59, 59, 999); // End of day
    
    return now >= start && now <= end;
};

/**
 * Check if automation is currently active based on period type
 * @param automation - Whether automation is enabled
 * @param automationType - Type of automation ('automatic_suggestions')
 * @param automationPeriod - Period type ('days' | 'months')
 * @param automationStartDay - Start day (if period is 'days')
 * @param automationEndDay - End day (if period is 'days')
 * @param automationStartDate - Start date (if period is 'months')
 * @param automationEndDate - End date (if period is 'months')
 * @returns true if automation is currently active
 */
export const isAutomationActive = (
    automation?: boolean,
    automationType?: string,
    automationPeriod?: 'days' | 'months',
    automationStartDay?: string,
    automationEndDay?: string,
    automationStartDate?: Date | string,
    automationEndDate?: Date | string
): boolean => {
    // Automation must be enabled
    if (!automation) return false;
    
    // Automation type must be automatic_suggestions
    if (automationType !== 'automatic_suggestions') return false;
    
    // Check based on period type
    if (automationPeriod === 'days') {
        // Only the start day is needed: the material is visible for a fixed window
        // (AUTOMATION_VISIBILITY_HOURS) starting from that day, then auto-hidden.
        if (!automationStartDay) return false;
        return isWithinStartDayWindow(automationStartDay);
    } else if (automationPeriod === 'months') {
        if (!automationStartDate || !automationEndDate) return false;
        return isCurrentDateInRange(automationStartDate, automationEndDate);
    }
    
    return false;
};

/**
 * Get the most recent occurrence of a start day (e.g., most recent Monday)
 * @param startDay - Day name (e.g., 'Monday')
 * @returns Date of the most recent occurrence of that day
 */
const getMostRecentStartDay = (startDay: string): Date => {
    const now = new Date();
    now.setHours(0, 0, 0, 0);
    
    const currentDayIndex = now.getDay(); // 0 = Sunday, 6 = Saturday
    const startDayIndex = daysOfWeek.indexOf(startDay);
    
    console.log(`[getMostRecentStartDay] now: ${now.toISOString()}, currentDayIndex: ${currentDayIndex}, startDay: ${startDay}, startDayIndex: ${startDayIndex}`);
    
    if (startDayIndex === -1) return now;
    
    // Calculate days since the most recent start day
    let daysSinceStart = currentDayIndex - startDayIndex;
    if (daysSinceStart < 0) {
        daysSinceStart += 7; // Wrap around to previous week
    }
    
    console.log(`[getMostRecentStartDay] daysSinceStart: ${daysSinceStart}`);
    
    const mostRecentStart = new Date(now);
    mostRecentStart.setDate(now.getDate() - daysSinceStart);
    mostRecentStart.setHours(0, 0, 0, 0);
    
    console.log(`[getMostRecentStartDay] mostRecentStart: ${mostRecentStart.toISOString()}`);

    return mostRecentStart;
};

/**
 * Check if "now" falls within the visibility window that starts at the most recent
 * occurrence of the given start day and lasts for `windowHours` hours.
 * Example: startDay = 'Monday', windowHours = 96 → visible from Monday 00:00 until
 * Friday 00:00. Recurs weekly.
 * @param startDay - Start day name (e.g., 'Monday')
 * @param windowHours - Length of the visibility window in hours (default 96)
 * @returns true if the current time is inside the window
 */
export const isWithinStartDayWindow = (startDay: string, windowHours: number = AUTOMATION_VISIBILITY_HOURS): boolean => {
    if (!startDay || daysOfWeek.indexOf(startDay) === -1) {
        console.log('[isWithinStartDayWindow] Invalid start day:', startDay);
        return false;
    }

    const now = new Date();
    const windowStart = getMostRecentStartDay(startDay); // normalized to 00:00
    const windowEnd = new Date(windowStart.getTime() + windowHours * 60 * 60 * 1000);

    const result = now >= windowStart && now < windowEnd;

    console.log('[isWithinStartDayWindow]', {
        startDay,
        windowHours,
        windowStart: windowStart.toISOString(),
        windowEnd: windowEnd.toISOString(),
        now: now.toISOString(),
        result
    });

    return result;
};

/**
 * Get the most recent occurrence of a start day at or before a given reference date (00:00).
 * Used to find which start-day window a selection belongs to.
 */
const getStartDayWindowStartForDate = (startDay: string, referenceDate: Date): Date => {
    const ref = new Date(referenceDate);
    ref.setHours(0, 0, 0, 0);

    const startDayIndex = daysOfWeek.indexOf(startDay);
    if (startDayIndex === -1) return ref;

    let daysSinceStart = ref.getDay() - startDayIndex;
    if (daysSinceStart < 0) daysSinceStart += 7;

    const windowStart = new Date(ref);
    windowStart.setDate(ref.getDate() - daysSinceStart);
    windowStart.setHours(0, 0, 0, 0);
    return windowStart;
};

/**
 * Has a user's selection outlived its start-day visibility window?
 * The window begins at the most recent start-day occurrence on/before the selection
 * time and lasts `windowHours` hours. The selection should be kept until that window
 * ends (so it stays the user's current selection for the full window), then cleaned up.
 * @param startDay - Start day name (e.g., 'Thursday')
 * @param selectedAt - When the user made the selection
 * @param windowHours - Length of the window in hours (default 96)
 * @returns true if the window has ended and the selection should be removed
 */
export const hasStartDayWindowExpired = (
    startDay?: string,
    selectedAt?: Date | string,
    windowHours: number = AUTOMATION_VISIBILITY_HOURS
): boolean => {
    // If we cannot determine the window, do NOT expire it here (avoid destroying selections).
    if (!startDay || daysOfWeek.indexOf(startDay) === -1 || !selectedAt) return false;

    const windowStart = getStartDayWindowStartForDate(startDay, new Date(selectedAt));
    const windowEnd = new Date(windowStart.getTime() + windowHours * 60 * 60 * 1000);
    const expired = new Date() >= windowEnd;

    console.log('[hasStartDayWindowExpired]', {
        startDay,
        windowHours,
        selectedAt: new Date(selectedAt).toISOString(),
        windowStart: windowStart.toISOString(),
        windowEnd: windowEnd.toISOString(),
        expired
    });

    return expired;
};

/**
 * Check if selections are from a previous period and should be cleared
 * This is used to determine when to clear old material selections for automatic_suggestions
 * @param automationPeriod - Period type ('days' | 'months')
 * @param automationStartDay - Start day (if period is 'days')
 * @param automationStartDate - Start date (if period is 'months')
 * @param sectionUpdatedAt - When the section was last updated (to detect if selections are from previous period)
 * @returns true if selections are from a previous period and should be cleared
 */
export const isStartOfNewPeriod = (
    automationPeriod?: 'days' | 'months',
    automationStartDay?: string,
    automationStartDate?: Date | string,
    sectionUpdatedAt?: Date | string
): boolean => {
    console.log(`[isStartOfNewPeriod] Called with: period=${automationPeriod}, startDay=${automationStartDay}, updatedAt=${sectionUpdatedAt}`);
    
    if (!automationPeriod || !sectionUpdatedAt) {
        console.log(`[isStartOfNewPeriod] Returning false - missing automationPeriod or sectionUpdatedAt`);
        return false;
    }

    const updatedAt = new Date(sectionUpdatedAt);
    updatedAt.setHours(0, 0, 0, 0);
    console.log(`[isStartOfNewPeriod] updatedAt (normalized): ${updatedAt.toISOString()}`);

    if (automationPeriod === 'days') {
        // For weekly automation, check if section was updated before the most recent start day
        if (!automationStartDay) {
            console.log(`[isStartOfNewPeriod] Returning false - missing automationStartDay`);
            return false;
        }
        
        const mostRecentStart = getMostRecentStartDay(automationStartDay);
        console.log(`[isStartOfNewPeriod] mostRecentStart: ${mostRecentStart.toISOString()}`);
        console.log(`[isStartOfNewPeriod] updatedAt < mostRecentStart: ${updatedAt < mostRecentStart}`);
        
        // If section was updated before the most recent start day, selections are from previous period
        // Example: Start day is Monday, today is Wednesday, section was updated last Friday
        // mostRecentStart = this Monday, updatedAt = last Friday
        // last Friday < this Monday → true → clear selections
        const result = updatedAt < mostRecentStart;
        console.log(`[isStartOfNewPeriod] Returning ${result} for 'days' period`);
        return result;
    } else if (automationPeriod === 'months') {
        // For monthly automation, check if section was updated before the current period start
        if (!automationStartDate) {
            console.log(`[isStartOfNewPeriod] Returning false - missing automationStartDate`);
            return false;
        }
        
        const now = new Date();
        now.setHours(0, 0, 0, 0);
        
        const startDate = new Date(automationStartDate);
        const startDay = startDate.getDate();
        
        // Calculate the most recent occurrence of the start day in current or previous month
        let mostRecentStart = new Date(now.getFullYear(), now.getMonth(), startDay);
        mostRecentStart.setHours(0, 0, 0, 0);
        
        // If the start day hasn't occurred yet this month, use previous month
        if (mostRecentStart > now) {
            mostRecentStart = new Date(now.getFullYear(), now.getMonth() - 1, startDay);
            mostRecentStart.setHours(0, 0, 0, 0);
        }
        
        console.log(`[isStartOfNewPeriod] mostRecentStart: ${mostRecentStart.toISOString()}`);
        
        // If section was updated before the most recent start date, selections are from previous period
        const result = updatedAt < mostRecentStart;
        console.log(`[isStartOfNewPeriod] Returning ${result} for 'months' period`);
        return result;
    }
    
    console.log(`[isStartOfNewPeriod] Returning false - unknown period type`);
    return false;
};

