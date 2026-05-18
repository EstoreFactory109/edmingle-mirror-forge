/**
 * One-time migration: backfill `hidden` on Course documents.
 *
 * Why: the public listing endpoint filters non-admin viewers with
 *   { is_published: true, hidden: { $ne: true } }
 * Documents where `hidden` is stored as `null` (rather than `false` or absent)
 * were silently excluded for non-admin users, causing published courses to
 * disappear from the /courses page. This script sets `hidden: false` on every
 * course where the field is `null` or missing.
 *
 * Usage (from edmingle-mirror-forge root):
 *   # Preview counts only (no writes)
 *   pnpm exec cross-env DOTENV_CONFIG_PATH=server/.env tsx server/src/scripts/backfill-course-hidden.ts --dry-run
 *
 *   # Apply updates
 *   pnpm exec cross-env DOTENV_CONFIG_PATH=server/.env tsx server/src/scripts/backfill-course-hidden.ts
 */

import 'dotenv/config';
import { connect, disconnect } from 'mongoose';
import { env } from '@/config/configurations';
import Course from '@/models/Courses/course.model';
import logger from '@/utils/logger';

const dryRun = process.argv.includes('--dry-run');

const filter = {
  $or: [
    { hidden: null },
    { hidden: { $exists: false } },
  ],
};

async function runMigration(): Promise<void> {
  if (!env.mongoUri || !env.mongoDbName) {
    throw new Error('MONGODB_URI and DB_NAME must be set in server/.env');
  }

  logger.info('=== Backfill Course.hidden (null / missing → false) ===');
  logger.info(`Mode: ${dryRun ? 'DRY RUN (no writes)' : 'LIVE'}`);
  logger.info(`Database: ${env.mongoDbName}`);

  await connect(`${env.mongoUri}/${env.mongoDbName}`);
  logger.info('Connected to MongoDB');

  const count = await Course.countDocuments(filter);
  logger.info(`Courses with hidden=null or hidden missing: ${count}`);

  if (count === 0) {
    logger.info('Nothing to update.');
    return;
  }

  if (dryRun) {
    logger.info(`Would update ${count} course document(s) to set hidden=false`);
    logger.info('Re-run without --dry-run to apply changes.');
    return;
  }

  const result = await Course.updateMany(filter, { $set: { hidden: false } });
  logger.info(`Updated ${result.modifiedCount} course document(s) to hidden=false`);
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
