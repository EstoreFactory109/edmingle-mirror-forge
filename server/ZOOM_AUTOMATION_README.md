# Zoom Automation Service

This service automatically manages Zoom meetings for batch schedules using cron jobs. The automation runs continuously in the background and can be controlled via settings.

## Features

### 1. Automatic Meeting Creation
- **Schedule**: Runs every 30 minutes (`*/30 * * * *`)
- **Time Window**: 6AM to 11PM daily
- **Trigger**: Creates Zoom meetings 30 minutes before batch start time
- **Logic**: 
  - Only runs between 6AM and 11PM
  - Checks batch schedules for the current day
  - Finds schedules starting within the next 30 minutes
  - Creates new Zoom meetings for all matching batches (replaces existing ones as they may have expired)
  - Only processes batches within their active period (between start_date and end_date)

### 2. Automatic Recording Fetch
- **Schedule**: Runs every 30 minutes (`*/30 * * * *`)
- **Time Window**: 10AM to 1AM daily (spans midnight)
- **Trigger**: Fetches recording links 2 hours after batch end time
- **Logic**:
  - Only runs between 10AM and 1AM (next day)
  - Checks batch schedules that ended 2 hours ago
  - Fetches recording URLs for batches that have Zoom meetings but no recording URL
  - Only processes batches within their active period

## Configuration

### Settings File: `src/config/automation.settings.ts`

```typescript
export const automationSettings: AutomationSettings = {
    // Enable meeting creation automation - creates Zoom meetings 30 minutes before batch start
    enableMeetingCreation: true,
    
    // Enable recording fetch automation - fetches recordings 2 hours after batch ends
    enableRecordingFetch: true
};
```

### How to Control Automation:
1. **Enable/Disable**: Set the boolean values in `automation.settings.ts`
2. **Default**: All automations are enabled by default (`true`)
3. **Restart Required**: Changes require server restart to take effect
4. **Individual Control**: You can enable/disable each automation independently

## Service Architecture

### Files Created/Modified:
1. **`src/services/BackgroundAutomation/zoomAutomations.service.ts`** - Main automation service
2. **`src/repository/Automations/zoomAutomation.repository.ts`** - Database operations
3. **`src/config/automation.settings.ts`** - Settings file to control automation
4. **`src/index.ts`** - Modified to start automation on server startup

### Dependencies Added:
- `node-cron` - For scheduling cron jobs
- `@types/node-cron` - TypeScript types

## How It Works

### Meeting Creation Process:
1. Cron job runs every 30 minutes
2. Gets current day of week and time
3. Queries `BatchSchedule` for schedules starting within next 30 minutes
4. For each matching schedule:
   - Checks if batch already has a Zoom meeting
   - Verifies batch is in active period
   - Creates Zoom meeting using existing `ZoomService`
   - Updates batch with meeting details

### Recording Fetch Process:
1. Cron job runs every hour
2. Gets current day of week and time (2 hours ago)
3. Queries `BatchSchedule` for schedules that ended 2 hours ago
4. For each matching schedule:
   - Checks if batch has Zoom meeting but no recording URL
   - Verifies batch is in active period
   - Fetches recording using existing `ZoomService`
   - Updates batch with recording URL

## Database Models Used

### BatchSchedule Model:
- `batch_id` - Reference to batch
- `day_of_week` - Day of week (0=Sunday, 1=Monday, etc.)
- `start_time` - Start time in HH:MM format
- `end_time` - End time in HH:MM format

### Batch Model:
- `zoom_meeting_id` - Zoom meeting ID
- `zoom_meeting_password` - Meeting password
- `zoom_join_url` - Join URL
- `zoom_start_url` - Start URL
- `zoom_meeting_recording_url` - Recording URL

## Error Handling

- All operations are wrapped in try-catch blocks
- Errors are logged using the existing logger
- Failed operations don't stop the automation service
- Individual batch failures don't affect other batches

## Testing

You can test the automation by:
1. Create a batch with a schedule
2. Check logs for automation activity
3. Verify Zoom meetings and recordings are created/updated
4. Use the manual trigger methods in the service for testing (if needed)

## Notes

- The service starts automatically when the server starts
- All existing functionality remains unchanged
- The automation only affects batches with schedules
- Time calculations use the server's local timezone
- The service is designed to be fault-tolerant and continue running even if individual operations fail
- **Meeting Creation**: Always creates new meetings (replaces existing ones) to ensure links are fresh and not expired
- **Recording Fetch**: Only fetches recordings for batches that don't already have a recording URL
- **Time Windows**: Both automations respect specific time windows to avoid unnecessary processing during off-hours
- **Frequency**: Both automations run every 30 minutes within their respective time windows
