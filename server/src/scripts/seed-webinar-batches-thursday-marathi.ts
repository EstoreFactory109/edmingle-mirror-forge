/**
 * Add a Thursday schedule to each of the 12 existing "P101 Smart Care Prenatal
 * Onwards Program(Marathi)" time-slot batches (created by
 * seed-webinar-batches-marathi.ts) — the Marathi counterpart of
 * seed-webinar-batches-thursday.ts.
 *
 * Deliberately does NOT create new batches: a batch is one time slot with one
 * student roster, and Thursday is just another day that same cohort meets. This
 * script adds a 4th BatchSchedule (day_of_week=4) to each existing batch,
 * copying that batch's start_time/end_time verbatim from its existing
 * Mon/Wed/Fri schedule (never recomputed from the title) so "same timings" is
 * guaranteed exactly, not re-derived.
 *
 * Unlike the Mon/Wed/Fri schedules (webinar_link_mode: 'single', one link per
 * weekday under the WebinarJam base), Thursday uses webinar_link_mode:
 * 'multiple' with a single shared class-topics listing page — this needs
 * MSG91_WA_WEBINAR_MULTI_TEMPLATE / MSG91_WA_WEBINAR_MULTI_BUTTON_BASE_URL to be
 * configured (see server/src/config/configurations.ts) or sends fall back to
 * the inline-link class_remainder template.
 *
 * Usage (from repo root):
 *   DOTENV_CONFIG_PATH=server/.env npx tsx server/src/scripts/seed-webinar-batches-thursday-marathi.ts --dry-run
 *   DOTENV_CONFIG_PATH=server/.env npx tsx server/src/scripts/seed-webinar-batches-thursday-marathi.ts
 */

import 'dotenv/config';
import { connect, disconnect } from 'mongoose';
import { env } from '@/config/configurations';
import Course from '@/models/Courses/course.model';
import Batch from '@/models/Courses/batches.model';
import BatchSchedule from '@/models/Courses/batch_schedules';
import logger from '@/utils/logger';

const dryRun = process.argv.includes('--dry-run');

const TARGET_COURSE_TITLE = 'P101 Smart Care Prenatal Onwards Program(Marathi)';
const TARGET_COURSE_TYPE = 'webinar';
const TITLE_PREFIX = 'P101 Smart Care Prenatal Onwards Program(Marathi)';
const THURSDAY = 4; // day_of_week per batch_schedules.ts: 0=Sunday .. 6=Saturday
const WEBINAR_LINK = 'https://pregnancy-101.netlify.app/class-topics-marathi/';
const WEBINAR_LINK_MODE = 'multiple';

async function main(): Promise<void> {
    if (!env.mongoUri || !env.mongoDbName) {
        throw new Error('MONGODB_URI and DB_NAME must be set in server/.env');
    }

    logger.info('=== Add Thursday schedule to existing webinar batches (Marathi) ===');
    logger.info(`Mode: ${dryRun ? 'DRY RUN (no writes)' : 'LIVE'}`);
    logger.info(`Database: ${env.mongoDbName}`);

    await connect(`${env.mongoUri}/${env.mongoDbName}`);
    logger.info('Connected to MongoDB');

    const course = await Course.findOne({ title: TARGET_COURSE_TITLE, types: TARGET_COURSE_TYPE }).select('_id').lean();
    if (!course) throw new Error(`Target course not found: "${TARGET_COURSE_TITLE}" (${TARGET_COURSE_TYPE})`);
    const courseId = (course as any)._id;
    logger.info(`Target course: "${TARGET_COURSE_TITLE}" (${courseId})`);

    const batches = await Batch.find({ course_id: courseId, title: new RegExp(`^${TITLE_PREFIX.replace(/[()]/g, '\\$&')} -`) })
        .select('_id title schedule')
        .sort({ title: 1 })
        .lean();

    if (batches.length === 0) {
        throw new Error(`No existing "${TITLE_PREFIX} - ..." batches found for this course — run seed-webinar-batches-marathi.ts first.`);
    }
    logger.info(`Found ${batches.length} existing time-slot batches`);

    type Planned = { batchId: string; title: string; startTime: string; endTime: string };
    const planned: Planned[] = [];
    const problems: string[] = [];

    for (const b of batches as any[]) {
        const existingSchedules = await BatchSchedule.find({ batch_id: b._id }).select('day_of_week start_time end_time').lean();
        if (existingSchedules.length === 0) {
            problems.push(`"${b.title}" (${b._id}) has no existing schedules to copy a time from`);
            continue;
        }
        const alreadyHasThursday = existingSchedules.some((s: any) => s.day_of_week === THURSDAY);
        if (alreadyHasThursday) {
            problems.push(`"${b.title}" (${b._id}) already has a Thursday schedule`);
            continue;
        }
        // All existing schedules on a batch share the same time (one batch = one
        // time slot) — copy from the first one, verbatim, no recomputation.
        const reference = existingSchedules[0] as any;
        planned.push({
            batchId: b._id.toString(),
            title: b.title,
            startTime: reference.start_time,
            endTime: reference.end_time,
        });
    }

    if (problems.length > 0) {
        logger.error(`${problems.length} batch(es) could not be planned — stopping without writing anything:`);
        for (const p of problems) logger.error(`  - ${p}`);
        throw new Error('Unresolved batches — see errors above. Fix or investigate before re-running.');
    }

    logger.info(`Resolved Thursday schedule for all ${planned.length} batches:`);
    for (const p of planned) {
        logger.info(`  "${p.title}" -> Thursday ${p.startTime}-${p.endTime}  mode=${WEBINAR_LINK_MODE}  link=${WEBINAR_LINK}`);
    }

    if (dryRun) {
        logger.info(`\nDRY RUN complete. Would create ${planned.length} Thursday schedules. No writes performed.`);
        return;
    }

    let created = 0;
    for (const p of planned) {
        const schedule = await BatchSchedule.create({
            batch_id: p.batchId,
            day_of_week: THURSDAY,
            start_time: p.startTime,
            end_time: p.endTime,
            webinar_link: WEBINAR_LINK,
            webinar_link_mode: WEBINAR_LINK_MODE,
        });
        await Batch.updateOne({ _id: p.batchId }, { $addToSet: { schedule: schedule._id } });
        created++;
        logger.info(`Added Thursday schedule to "${p.title}" (${schedule._id})`);
    }

    logger.info(`\nDone. Created ${created} Thursday schedules across ${planned.length} batches.`);
}

main()
    .then(async () => {
        await disconnect();
        process.exit(0);
    })
    .catch(async (error) => {
        logger.error(`Seed failed: ${error}`);
        await disconnect().catch(() => undefined);
        process.exit(1);
    });
