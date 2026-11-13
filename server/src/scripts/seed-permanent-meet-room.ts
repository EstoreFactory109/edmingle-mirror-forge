/**
 * Create the Demo Class room as a persistent Google Meet space and make it the
 * active "Demo Class" row in permanent_zoom_meetings (replaces the Zoom type-3 room
 * seeded by seed-permanent-zoom-meeting.ts).
 *
 * What a LIVE run does (this writes to whatever DB server/.env points at):
 *   1. Creates one Meet space owned by GOOGLE_MEET_HOST_EMAIL (falling back to
 *      DEMO_HOST_EMAIL), which needs the Meet auth env vars set.
 *   2. Inserts a new permanent_zoom_meetings row for it (is_active: true).
 *   3. Sets any OTHER active "Demo Class" row to is_active: false. The old Zoom row is
 *      kept, so rolling back is flipping is_active on it again.
 *
 * Default is a DRY RUN that makes no Google or database calls: pass --apply to write.
 *
 * Usage (from repo root):
 *   pnpm exec cross-env DOTENV_CONFIG_PATH=server/.env tsx server/src/scripts/seed-permanent-meet-room.ts
 *   pnpm exec cross-env DOTENV_CONFIG_PATH=server/.env tsx server/src/scripts/seed-permanent-meet-room.ts --apply
 */

import 'dotenv/config';
import { connect, disconnect } from 'mongoose';
import { env } from '@/config/configurations';
import GoogleMeetService from '@/services/meet/meet.service';
import PermanentZoomMeeting from '@/models/Meeting/permanent_zoom_meeting.model';
import logger from '@/utils/logger';

const apply = process.argv.includes('--apply');

// Same host the Zoom Demo Class room used.
const DEMO_HOST_EMAIL = process.env.DEMO_HOST_EMAIL || 'rita@pregnancy101.in';
const TOPIC = 'Demo Class';

async function main(): Promise<void> {
  logger.info('=== Seed permanent Google Meet room (Demo Class) ===');
  logger.info(`Mode: ${apply ? 'LIVE (writes)' : 'DRY RUN (no Google or DB calls)'}`);
  logger.info(`Host: ${DEMO_HOST_EMAIL}, access type: ${env.googleMeetAccessType}`);

  if (!apply) {
    logger.info('Would: create a Meet space, insert it as the active Demo Class row, deactivate other active Demo Class rows.');
    logger.info(`Meet configured: ${GoogleMeetService.isConfigured()}`);
    return;
  }

  if (!GoogleMeetService.isConfigured()) {
    throw new Error('Set GOOGLE_MEET_SERVICE_ACCOUNT_EMAIL and GOOGLE_MEET_SERVICE_ACCOUNT_KEY first.');
  }
  if (!env.mongoUri || !env.mongoDbName) {
    throw new Error('MONGODB_URI and DB_NAME must be set in server/.env');
  }

  // dbName must be passed explicitly, otherwise this lands in an empty default database.
  await connect(env.mongoUri, { dbName: env.mongoDbName });
  logger.info(`Connected to MongoDB (${env.mongoDbName})`);

  // The account that really owns the room (GOOGLE_MEET_HOST_EMAIL wins over DEMO_HOST_EMAIL).
  const owner = GoogleMeetService.hostFor(DEMO_HOST_EMAIL);
  const space = await GoogleMeetService.createSpace(DEMO_HOST_EMAIL);

  await PermanentZoomMeeting.create({
    uuid: space.spaceName,
    meeting_id: space.spaceName,
    host_id: owner,
    host_email: owner,
    topic: TOPIC,
    type: 3,
    status: 'waiting',
    timezone: 'Asia/Kolkata',
    agenda: TOPIC,
    join_url: space.meetingUri,
    start_url: space.meetingUri, // Meet has no separate host link
    // Zoom-era settings flags are required by the schema; they have no effect on Meet.
    settings: {
      join_before_host: true,
      mute_upon_entry: false,
      waiting_room: false,
      private_meeting: false,
      auto_recording: 'cloud',
    },
    zoom_created_at: new Date(),
    is_active: true,
  });

  const deactivated = await PermanentZoomMeeting.updateMany(
    { topic: TOPIC, is_active: true, meeting_id: { $ne: space.spaceName } },
    { $set: { is_active: false } }
  );

  logger.info(`Demo Class room is now ${space.meetingUri}`);
  logger.info(`Deactivated ${deactivated.modifiedCount} previous active Demo Class row(s)`);
}

main()
  .catch((err) => {
    logger.error(`Seed failed: ${err?.response?.data ? JSON.stringify(err.response.data) : err.message}`);
    process.exitCode = 1;
  })
  .finally(async () => {
    await disconnect().catch(() => undefined);
  });
