# WhatsApp Reminder Integration

This document describes the WhatsApp reminder automation that sends meeting links to students when Zoom meetings are created.

## Overview

When a Zoom meeting is created for a batch, the system automatically sends WhatsApp reminders to all enrolled students with the meeting join link.

## Configuration

Add the following environment variables to your `.env` file:

```env
WHATSAPP_MESSAGE_BASE_URI=https://app.convora.io/api/v1/whatsapp/send/template
WHATSAPP_MESSAGE_TOKEN=your_whatsapp_api_token
WHATSAPP_MESSAGE_PHONE_NUMBER_ID=your_phone_number_id
WHATSAPP_MESSAGE_REMAINDER_TEMPLATE_ID=your_remainder_template_id
```

## Implementation Details

### 1. Configuration Update
- Added `whatsappApiMessageRemainderTemplateId` to `/server/src/config/configurations.ts`

### 2. WhatsApp Reminder Service
- Created `/server/src/services/Whatsapp/sendReminder.service.ts`
- Provides methods for:
  - Sending individual reminders
  - Bulk reminder sending to multiple students

### 3. Integration with Zoom Meeting Creation
- Modified `/server/src/repository/zoom/zoom.repository.ts`
- After creating a Zoom meeting and saving URLs to the batch:
  1. Fetches all students enrolled in the batch
  2. Extracts their phone numbers
  3. Sends WhatsApp reminders asynchronously
  4. Logs results without failing the meeting creation

## API Format

The WhatsApp API is called using the following format:

```
GET https://app.convora.io/api/v1/whatsapp/send/template
  ?apiToken={WHATSAPP_MESSAGE_TOKEN}
  &phone_number_id={WHATSAPP_MESSAGE_PHONE_NUMBER_ID}
  &template_id={WHATSAPP_MESSAGE_REMAINDER_TEMPLATE_ID}
  &templateVariable-meetinglink-2={ZOOM_MEETING_JOIN_LINK}
  &phone_number={PHONE_NUMBER_OF_USER}
```

## Testing

Run the test file to verify configuration:

```bash
npm run test:whatsapp-reminder
# or
ts-node src/tests/whatsappReminder.test.ts
```

## Error Handling

- WhatsApp reminder failures don't affect Zoom meeting creation
- All errors are logged but don't break the main flow
- Bulk sending continues even if some messages fail

## Logging

The system logs:
- Number of students to receive reminders
- Success/failure of reminder sending
- Individual phone numbers that failed (in bulk operations)

## Important Notes

1. Reminders are sent asynchronously to avoid blocking the meeting creation
2. Only students with valid phone numbers receive reminders
3. The system handles cases where:
   - No students are enrolled in the batch
   - Students don't have phone numbers
   - WhatsApp API is unavailable

## Maintenance

To modify the reminder behavior:
1. Update the template variables in `sendReminder.service.ts`
2. Adjust the reminder timing or conditions in `zoom.repository.ts`
3. Add new template variables as needed in the service
