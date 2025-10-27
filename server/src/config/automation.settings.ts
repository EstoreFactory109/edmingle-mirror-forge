/**
 * Automation Settings Configuration
 * 
 * This file controls which background automations are enabled.
 * Set to false to disable specific automations.
 * All automations are enabled by default.
 */

export interface AutomationSettings {
    // Zoom meeting creation automation (runs every 30 minutes)
    enableMeetingCreation: boolean;
    
    // Zoom recording fetch automation (runs every hour)
    enableRecordingFetch: boolean;
}

export const automationSettings: AutomationSettings = {
    // Enable meeting creation automation - creates Zoom meetings 30 minutes before batch start
    enableMeetingCreation: true,
    
    // Enable recording fetch automation - fetches recordings 2 hours after batch ends
    enableRecordingFetch: true
};

export default automationSettings;
