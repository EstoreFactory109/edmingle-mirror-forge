/**
 * One-time migration: replace vidhi@pregnancy101.in with support@pregnancy101.in
 * in all collections used when allocating emails and generating Zoom links.
 *
 * Usage (from edmingle-mirror-forge root):
 *   # Preview counts only (no writes)
 *   pnpm exec cross-env DOTENV_CONFIG_PATH=server/.env tsx server/src/scripts/migrate-vidhi-to-support-email.ts --dry-run
 *
 *   # Apply updates
 *   pnpm exec cross-env DOTENV_CONFIG_PATH=server/.env tsx server/src/scripts/migrate-vidhi-to-support-email.ts
 */

import 'dotenv/config';
import mongoose, { connect, disconnect } from 'mongoose';
import { env } from '@/config/configurations';
import BatchSchedule from '@/models/Courses/batch_schedules';
import ExtraClass from '@/models/Courses/extraClass.model';
import ZoomMeeting from '@/models/Meeting/meeting.model';
import logger from '@/utils/logger';

const OLD_EMAIL = 'vidhi@pregnancy101.in';
const NEW_EMAIL = 'support@pregnancy101.in';

/** Legacy typo variant, if any documents used it */
const OLD_EMAIL_VARIANTS = [OLD_EMAIL, 'vidhi@pefnancy101.in'];

const dryRun = process.argv.includes('--dry-run');

type MigrationTarget = {
  name: string;
  model: { countDocuments: (filter: object) => Promise<number>; updateMany: (filter: object, update: object) => Promise<{ modifiedCount?: number }> };
  field: string;
};

async function migrateCollection(target: MigrationTarget): Promise<number> {
  const filter = { [target.field]: { $in: OLD_EMAIL_VARIANTS } };
  const count = await target.model.countDocuments(filter);

  if (count === 0) {
    logger.info(`[${target.name}] No documents to update`);
    return 0;
  }

  if (dryRun) {
    logger.info(`[${target.name}] Would update ${count} document(s) on field "${target.field}"`);
    return count;
  }

  const result = await target.model.updateMany(filter, { $set: { [target.field]: NEW_EMAIL } });
  const modified = result.modifiedCount ?? count;
  logger.info(`[${target.name}] Updated ${modified} document(s) on field "${target.field}"`);
  return modified;
}

async function migrateLegacyBatchesCollection(): Promise<number> {
  const db = mongoose.connection.db;
  if (!db) {
    logger.warn('[batches] Skipped legacy emailforTheMeeting check (no DB connection)');
    return 0;
  }

  const collection = db.collection('batches');
  const filter = { emailforTheMeeting: { $in: OLD_EMAIL_VARIANTS } };
  const count = await collection.countDocuments(filter);

  if (count === 0) {
    logger.info('[batches] No legacy batch documents with emailforTheMeeting to update');
    return 0;
  }

  if (dryRun) {
    logger.info(`[batches] Would update ${count} legacy document(s) on field "emailforTheMeeting"`);
    return count;
  }

  const result = await collection.updateMany(filter, { $set: { emailforTheMeeting: NEW_EMAIL } });
  logger.info(`[batches] Updated ${result.modifiedCount} legacy document(s) on field "emailforTheMeeting"`);
  return result.modifiedCount;
}

async function runMigration(): Promise<void> {
  if (!env.mongoUri || !env.mongoDbName) {
    throw new Error('MONGODB_URI and DB_NAME must be set in server/.env');
  }

  logger.info(`=== Migrate meeting email: ${OLD_EMAIL} → ${NEW_EMAIL} ===`);
  logger.info(`Mode: ${dryRun ? 'DRY RUN (no writes)' : 'LIVE'}`);
  logger.info(`Database: ${env.mongoDbName}`);

  await connect(`${env.mongoUri}/${env.mongoDbName}`);
  logger.info('Connected to MongoDB');

  const targets: MigrationTarget[] = [
    { name: 'BatchSchedule', model: BatchSchedule, field: 'emailforTheMeeting' },
    { name: 'ExtraClass', model: ExtraClass, field: 'emailForTheMeeting' },
    { name: 'ZoomMeeting', model: ZoomMeeting, field: 'host_email' },
  ];

  let total = 0;
  for (const target of targets) {
    total += await migrateCollection(target);
  }
  total += await migrateLegacyBatchesCollection();

  logger.info('--- Summary ---');
  if (dryRun) {
    logger.info(`Total documents that would be updated: ${total}`);
    logger.info('Re-run without --dry-run to apply changes.');
  } else {
    logger.info(`Total documents updated: ${total}`);
    logger.info(
      'Note: Existing Zoom meeting URLs on batches/extra classes are unchanged. ' +
        'New links will use support@ when automation runs for schedules with the updated email.'
    );
  }
}

runMigration()
  .then(async () => {
    await disconnect();
    process.exit(0);
  })
  .catch(async (error) => {
    logger.error(`Migration failed: ${error}`);
    await disconnect().catch(() => undefined);
    process.exit(1);
  });
