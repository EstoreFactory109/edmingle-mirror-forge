/**
 * Seed the Demo Class permanent Zoom meeting (type 3) into permanent_zoom_meetings.
 *
 * Usage (from repo root):
 *   pnpm exec cross-env DOTENV_CONFIG_PATH=server/.env tsx server/src/scripts/seed-permanent-zoom-meeting.ts --dry-run
 *   pnpm exec cross-env DOTENV_CONFIG_PATH=server/.env tsx server/src/scripts/seed-permanent-zoom-meeting.ts
 */

import 'dotenv/config';
import { connect, disconnect } from 'mongoose';
import { env } from '@/config/configurations';
import PermanentZoomMeeting from '@/models/Meeting/permanent_zoom_meeting.model';
import logger from '@/utils/logger';

const dryRun = process.argv.includes('--dry-run');

const DEMO_CLASS_MEETING = {
  uuid: 'ZVzQVE1FSQOPCn0S8Q6Ujg==',
  meeting_id: '86103283010',
  host_id: 'RrhJLtCwRuarZmo4vyzBSg',
  host_email: 'rita@pregnancy101.in',
  topic: 'Demo Class',
  type: 3,
  status: 'waiting',
  timezone: 'Asia/Kolkata',
  agenda: 'Demo Class',
  join_url:
    'https://us06web.zoom.us/j/86103283010?pwd=nFaL9S58kRcXAQ4d8ZGhRS9mjAqHBA.1',
  start_url:
    'https://us06web.zoom.us/s/86103283010?zak=eyJ0eXAiOiJKV1QiLCJzdiI6IjAwMDAwMiIsInptX3NrbSI6InptX28ybSIsImFsZyI6IkhTMjU2In0.eyJpc3MiOiJ3ZWIiLCJjbHQiOjAsIm1udW0iOiI4NjEwMzI4MzAxMCIsImF1ZCI6ImNsaWVudHNtIiwidWlkIjoiUnJoSkx0Q3dSdWFyWm1vNHZ5ekJTZyIsInppZCI6ImMzMDQxZWYxYjE5YjQ0ZTE5ODA5NDg0MDVlZjYzNTg3Iiwic2siOiI2NzczNzYyODY2ODMzNzc3NzI1Iiwic3R5IjoxLCJ3Y2QiOiJ1czA2IiwiZXhwIjoxNzc5Nzg3ODkwLCJpYXQiOjE3Nzk3ODA2OTAsImFpZCI6ImRFSkQ3REpJUUNLWEg0R3FPM0NMTnciLCJjaWQiOiIifQ.nLf4P186nSueDkZK4EQLXidSjodLCc9tUJ5D_uKulbg',
  password: '837188',
  encrypted_password: 'nFaL9S58kRcXAQ4d8ZGhRS9mjAqHBA.1',
  settings: {
    join_before_host: true,
    mute_upon_entry: false,
    waiting_room: false,
    private_meeting: false,
    auto_recording: 'cloud' as const,
  },
  zoom_created_at: new Date('2026-05-26T07:31:30Z'),
  is_active: true,
};

async function seedPermanentZoomMeeting(): Promise<void> {
  if (!env.mongoUri || !env.mongoDbName) {
    throw new Error('MONGODB_URI and DB_NAME must be set in server/.env');
  }

  logger.info('=== Seed permanent Zoom meeting (Demo Class) ===');
  logger.info(`Mode: ${dryRun ? 'DRY RUN (no writes)' : 'LIVE'}`);
  logger.info(`Database: ${env.mongoDbName}`);
  logger.info(`Meeting ID: ${DEMO_CLASS_MEETING.meeting_id}`);
  logger.info(`Host: ${DEMO_CLASS_MEETING.host_email}`);

  await connect(`${env.mongoUri}/${env.mongoDbName}`);
  logger.info('Connected to MongoDB');

  const existing = await PermanentZoomMeeting.findOne({
    meeting_id: DEMO_CLASS_MEETING.meeting_id,
  });

  if (existing) {
    logger.info(`Found existing document (_id=${existing._id})`);
    if (dryRun) {
      logger.info('Would upsert and refresh fields from seed payload.');
      return;
    }

    const updated = await PermanentZoomMeeting.findOneAndUpdate(
      { meeting_id: DEMO_CLASS_MEETING.meeting_id },
      { $set: DEMO_CLASS_MEETING },
      { new: true, runValidators: true }
    );
    logger.info(`Updated permanent meeting: ${updated?.topic} (${updated?._id})`);
    return;
  }

  if (dryRun) {
    logger.info('No existing document — would insert Demo Class permanent meeting.');
    return;
  }

  const created = await PermanentZoomMeeting.create(DEMO_CLASS_MEETING);
  logger.info(`Inserted permanent meeting: ${created.topic} (${created._id})`);
}

seedPermanentZoomMeeting()
  .then(async () => {
    await disconnect();
    process.exit(0);
  })
  .catch(async (error) => {
    logger.error(`Seed failed: ${error}`);
    await disconnect().catch(() => undefined);
    process.exit(1);
  });
