/**
 * Utility functions for checking automation date/day ranges
 */

const daysOfWeek = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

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
 * @param startDate - Start date string (ISO format)
 * @param endDate - End date string (ISO format)
 * @returns true if current date is within range (inclusive)
 */
export const isCurrentDateInRange = (startDate: string | Date, endDate: string | Date): boolean => {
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
    if (!automationStartDay || !automationEndDay) return false;
    return isCurrentDayInRange(automationStartDay, automationEndDay);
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

