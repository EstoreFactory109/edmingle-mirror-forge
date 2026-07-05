/**
 * Utility functions for checking automation date/day ranges.
 *
 * All comparisons are evaluated in IST (Asia/Kolkata), NOT the browser's local
 * timezone, so a video's visibility window is identical for every viewer
 * (India, USA, ...) and matches the IST-pinned server. This mirrors the server's
 * automation logic (see server/src/utils/automationUtils.ts + istDateUtils.ts).
 */
import { getCurrentISTDayOfWeek, getISTDateNumber, createISTDateWithOffset } from './istTimeUtils';

const daysOfWeek = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

// For 'days'-period automatic suggestions, a material is visible for this many hours
// starting at IST 00:00 of the chosen start day (recurring weekly), then auto-hidden.
// 96h = 4 full days, e.g. a Thursday start stays visible through all of Sunday
// (ends at Monday 00:00).
export const AUTOMATION_VISIBILITY_HOURS = 96;

/**
 * Get the most recent occurrence of a start day (e.g., most recent Monday) at
 * IST midnight, as an absolute instant.
 * @param startDay - Day name (e.g., 'Monday')
 */
const getMostRecentStartDay = (startDay: string): Date => {
  const startDayIndex = daysOfWeek.indexOf(startDay);
  // Fall back to IST midnight today for an invalid day name.
  if (startDayIndex === -1) return createISTDateWithOffset(new Date(), 0, 0, 0);

  // Days since the most recent start-day occurrence, using the IST weekday.
  const daysSinceStart = (getCurrentISTDayOfWeek() - startDayIndex + 7) % 7;
  return createISTDateWithOffset(new Date(), -daysSinceStart, 0, 0);
};

/**
 * Check if "now" falls within the visibility window that starts at the most recent
 * IST occurrence of the given start day and lasts for `windowHours` hours.
 * Example: startDay = 'Monday', windowHours = 96 → visible from Monday 00:00 IST
 * until Friday 00:00 IST. Recurs weekly.
 * @param startDay - Start day name (e.g., 'Monday')
 * @param windowHours - Length of the visibility window in hours (default 96)
 */
export const isWithinStartDayWindow = (startDay: string, windowHours: number = AUTOMATION_VISIBILITY_HOURS): boolean => {
  if (!startDay || daysOfWeek.indexOf(startDay) === -1) {
    return false;
  }

  const now = new Date();
  const windowStart = getMostRecentStartDay(startDay); // IST midnight
  const windowEnd = new Date(windowStart.getTime() + windowHours * 60 * 60 * 1000);

  return now >= windowStart && now < windowEnd;
};

/**
 * Check if the current IST day is within the automation day range (inclusive).
 * @param startDay - Start day name (e.g., 'Monday')
 * @param endDay - End day name (e.g., 'Friday')
 */
export const isCurrentDayInRange = (startDay: string, endDay: string): boolean => {
  const currentIndex = getCurrentISTDayOfWeek();

  const startIndex = daysOfWeek.indexOf(startDay);
  const endIndex = daysOfWeek.indexOf(endDay);

  if (startIndex === -1 || endIndex === -1) {
    return false;
  }

  if (startIndex <= endIndex) {
    // Normal range (e.g., Monday to Friday)
    return currentIndex >= startIndex && currentIndex <= endIndex;
  }
  // Wrapped range (e.g., Thursday to Sunday where Sunday=0, Thursday=4)
  return currentIndex >= startIndex || currentIndex <= endIndex;
};

/**
 * Check if the current IST calendar day is within the automation date range
 * (inclusive). Dates are compared by IST calendar day, so the range flips at IST
 * midnight for every viewer.
 * @param startDate - Start date (ISO string or Date)
 * @param endDate - End date (ISO string or Date)
 */
export const isCurrentDateInRange = (startDate: string | Date, endDate: string | Date): boolean => {
  const nowNum = getISTDateNumber(new Date());
  const startNum = getISTDateNumber(new Date(startDate));
  const endNum = getISTDateNumber(new Date(endDate));

  return nowNum >= startNum && nowNum <= endNum;
};

/**
 * Check if automation is currently active based on period type
 * @param automation - Whether automation is enabled
 * @param automationType - Type of automation ('automatic_suggestions')
 * @param automationPeriod - Period type ('days' or 'months')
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
  automationStartDate?: string | Date,
  automationEndDate?: string | Date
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
 * Check if a material is already selected by the current user
 * @param materialId - Material ID to check
 * @param materialSelected - Array of user-material selections
 * @param userId - Current user's ID
 * @returns true if material is already selected by the current user
 */
export const isMaterialSelected = (materialId: string, materialSelected?: any[], userId?: string): boolean => {
  if (!materialSelected || materialSelected.length === 0 || !userId) return false;
  
  return materialSelected.some(selection => {
    // Handle both populated and non-populated data
    const selectedMaterialId = selection.materialId?._id || selection.materialId;
    const selectedUserId = selection.userId?._id || selection.userId;
    
    return String(selectedMaterialId) === String(materialId) && String(selectedUserId) === String(userId);
  });
};

/**
 * Check if a material is in the user's selection history (previously watched)
 * @param materialId - Material ID to check
 * @param selectionHistory - Array of selection history entries
 * @returns true if material is in history
 */
export const isMaterialInHistory = (materialId: string, selectionHistory?: any[]): boolean => {
  if (!selectionHistory || selectionHistory.length === 0) return false;
  
  return selectionHistory.some(entry => {
    // Handle both populated and non-populated data
    const historyMaterialId = entry.materialId?._id || entry.materialId;
    return String(historyMaterialId) === String(materialId);
  });
};

/**
 * Get the list of materials that are available for selection (not in history)
 * @param materials - Array of all materials
 * @param selectionHistory - Array of selection history entries
 * @returns Array of materials that can still be selected
 */
export const getAvailableMaterials = (materials: any[], selectionHistory?: any[]): any[] => {
  if (!selectionHistory || selectionHistory.length === 0) return materials;
  
  return materials.filter(material => !isMaterialInHistory(material.id || material._id, selectionHistory));
};

