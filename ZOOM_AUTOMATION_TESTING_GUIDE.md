# Zoom Automation Testing Guide

This guide provides comprehensive instructions for testing the Zoom automation system in your application.

## 🚀 Quick Start Testing

### 1. **Start the Server**
```bash
cd server
npm run dev
# or
npm start
```

The automation service will start automatically when the server starts.

### 2. **Check Server Logs**
The automation service will start automatically and log its activity. Check your server console for automation messages.

## 🧪 Testing Methods

### **Method 1: Automated Testing (Time-Based)**

The automation runs automatically based on cron schedules:
- **Meeting Creation**: Every 30 minutes from 6AM to 11PM
- **Recording Fetch**: Every 30 minutes from 10AM to 1AM

### **Method 2: Create Test Data**

#### Step 1: Create a Test Batch
1. Go to your admin panel
2. Create a new batch with:
   - **Title**: "Test Automation Batch"
   - **Start Date**: Today or tomorrow
   - **End Date**: 1 month from start date
   - **Course**: Any existing course
   - **Trainer**: Any existing trainer

#### Step 2: Create Batch Schedule
Create a schedule for the test batch:
```json
{
  "batch_id": "YOUR_BATCH_ID",
  "day_of_week": 1,  // Monday (0=Sunday, 1=Monday, etc.)
  "start_time": "14:00",  // 2:00 PM
  "end_time": "15:00",    // 3:00 PM
  "emailforTheMeeting": "trainer@example.com"
}
```

#### Step 3: Test with Current Time
For immediate testing, create a schedule that starts within the next 30 minutes:
- If current time is 2:00 PM, set start_time to "14:15" (2:15 PM)
- This will trigger the automation when the cron job runs

### **Method 3: Monitor Automation Activity**

#### Meeting Creation Monitoring
1. Create a batch schedule for the current day
2. Set start_time to be 25-30 minutes from now
3. Monitor server logs for automation activity
4. Check if Zoom meetings are created

#### Recording Fetch Monitoring
1. Create a batch schedule that ended 2 hours ago
2. Ensure the batch has a Zoom meeting but no recording URL
3. Monitor server logs for automation activity
4. Check if recording URL is fetched and stored

## 📊 Monitoring and Verification

### **Check Server Logs**
```bash
# Watch server logs in real-time
tail -f server/logs/app.log
# or check console output if running in development mode
```

Look for these log messages:
- `"Starting Zoom automation service..."`
- `"Running scheduled meeting creation check..."`
- `"Found X upcoming batch schedules"`
- `"Creating Zoom meeting for batch..."`
- `"Successfully created Zoom meeting for batch..."`

### **Verify Database Changes**
Check the `batches` collection for:
- `zoom_meeting_id`: Should be populated
- `zoom_meeting_password`: Should be populated
- `zoom_join_url`: Should be populated
- `zoom_start_url`: Should be populated
- `zoom_meeting_recording_url`: Should be populated after recording fetch

### **Check Zoom API Integration**
1. Verify Zoom API credentials are configured
2. Check if meetings are actually created in your Zoom account
3. Verify meeting links are accessible

## ⚙️ Configuration Testing

### **Enable/Disable Automation**
Edit `server/src/config/automation.settings.ts`:
```typescript
export const automationSettings: AutomationSettings = {
    enableMeetingCreation: true,    // Set to false to disable
    enableRecordingFetch: true      // Set to false to disable
};
```

Restart the server after changes.

### **Test Time Windows**
- **Meeting Creation**: Only runs 6AM-11PM
- **Recording Fetch**: Only runs 10AM-1AM

To test outside these windows, use manual triggers.

## 🔧 Troubleshooting

### **Common Issues**

1. **"Failed to get Zoom access token"**
   - Check Zoom API credentials in environment variables
   - Verify Zoom app configuration

2. **"No upcoming batch schedules found"**
   - Ensure batch schedule exists for current day
   - Check if batch is within active period (start_date to end_date)
   - Verify time format (HH:MM, 24-hour)

3. **"Batch is not in active period"**
   - Check batch start_date and end_date
   - Ensure current time is between these dates

4. **Automation not running**
   - Check if automation is enabled in settings
   - Verify server is running
   - Check server logs for errors

### **Debug Information**

#### Check Server Logs
Monitor your server console for automation activity and any error messages.

#### Automation Control
The automation service starts automatically with the server. To restart automation, restart your server.

## 📝 Test Scenarios

### **Scenario 1: Basic Meeting Creation**
1. Create batch with schedule starting in 25 minutes
2. Wait for automation to run (every 30 minutes)
3. Verify meeting is created in database
4. Check Zoom account for new meeting

### **Scenario 2: Recording Fetch**
1. Create batch with completed meeting (2+ hours ago)
2. Ensure no recording URL exists
3. Wait for automation to run (every 30 minutes)
4. Verify recording URL is fetched and stored

### **Scenario 3: Error Handling**
1. Create batch with invalid Zoom credentials
2. Monitor server logs during automation
3. Verify error is logged but doesn't crash automation

### **Scenario 4: Time Window Testing**
1. Monitor meeting creation outside 6AM-11PM window
2. Monitor recording fetch outside 10AM-1AM window
3. Verify automation skips execution in logs

## 🎯 Success Criteria

✅ **Meeting Creation Test Passes When:**
- Batch schedule exists for current day
- Start time is within next 30 minutes
- Batch is in active period
- Zoom meeting is created successfully
- Database is updated with meeting details

✅ **Recording Fetch Test Passes When:**
- Batch has completed meeting (2+ hours ago)
- No recording URL exists
- Recording is fetched successfully
- Database is updated with recording URL

✅ **Automation Service Passes When:**
- Starts automatically with server
- Runs on schedule (every 30 minutes)
- Respects time windows
- Handles errors gracefully
- Logs all activities

## 📞 Support

If you encounter issues:
1. Check server logs first
2. Verify Zoom API configuration
3. Check database for data consistency
4. Review automation settings
5. Ensure batches have proper schedules and Zoom meeting IDs

---

**Note**: Always test in a development environment before deploying to production. The automation creates real Zoom meetings and may incur API usage costs.
