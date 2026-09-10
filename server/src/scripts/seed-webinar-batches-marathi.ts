/**
 * Seed 12 recurring webinar batches (one per time slot, 2 hours apart, 1-hour
 * sessions) onto "P101 Smart Care Prenatal Onwards Program(Marathi)", each
 * running Monday/Wednesday/Friday with a per-weekday webinar registration
 * link — the same structure as seed-webinar-batches.ts built for the English
 * "P101 Smart Care Prenatal Onwards Program", just pointed at the Marathi
 * course with its own three links (all webinar_link_mode: 'single').
 *
 * Each TIME SLOT is its own Batch (per batchReminderAutomation's cohort model —
 * a course can run several time slots per day, and a student's roster
 * membership on a specific batch is what determines which slot's reminder they
 * get). Each batch gets 3 BatchSchedule rows (Mon/Wed/Fri), sharing that batch's
 * time but using the link configured for that weekday.
 *
 * This writes directly to the Batch / BatchSchedule models (bypassing
 * batch.repository.ts, which is written for HTTP requests with an authenticated
 * admin caller). Because of that, this script reproduces by hand the thing the
 * repository would otherwise enforce: each new BatchSchedule id must be pushed
 * onto Batch.schedule[] after creation, or the batch document never learns
 * about its own schedules (see batch.repository.ts:295-304).
 *
 * The 11:30 PM slot is capped at 23:59 rather than a full 1-hour session: the
 * end_time validator compares minutes-of-day only (batch_schedules.ts:41-49), so
 * a session cannot cross midnight. Every other slot gets the full hour.
 *
 * The target course's `types` field is 'webinar' (matching the English course),
 * so batchReminderAutomation.service.ts will read each schedule's webinar_link
 * for WhatsApp reminders, same as it does for the English course.
 *
 * Usage (from repo root):
 *   DOTENV_CONFIG_PATH=server/.env npx tsx server/src/scripts/seed-webinar-batches-marathi.ts --dry-run
 *   DOTENV_CONFIG_PATH=server/.env npx tsx server/src/scripts/seed-webinar-batches-marathi.ts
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
const MAX_STUDENTS = 100;
const SESSION_MINUTES = 60;

type TimeSlot = { label: string; startMinutes: number };

// 1:30 AM through 11:30 PM, every 2 hours — same 12 slots as the English course.
const TIME_SLOTS: TimeSlot[] = Array.from({ length: 12 }, (_, i) => {
    const startMinutes = 90 + i * 120; // 90 = 01:30
    const hour24 = Math.floor(startMinutes / 60);
    const minute = startMinutes % 60;
    const hour12 = ((hour24 + 11) % 12) + 1;
    const suffix = hour24 < 12 ? 'AM' : 'PM';
    const label = `${hour12}:${String(minute).padStart(2, '0')} ${suffix}`;
    return { label, startMinutes };
});

function formatHHMM(totalMinutes: number): string {
    const h = Math.floor(totalMinutes / 60) % 24;
    const m = totalMinutes % 60;
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

// day_of_week per batch_schedules.ts: 0=Sunday .. 6=Saturday
const WEEKDAYS: Array<{ day_of_week: number; label: string; webinar_link: string }> = [
    { day_of_week: 1, label: 'Monday', webinar_link: 'https://event.webinarjam.com/k50r1k/register/v8nox1aq4' },
    { day_of_week: 3, label: 'Wednesday', webinar_link: 'https://event.webinarjam.com/k50r1k/register/5n815lakq' },
    { day_of_week: 5, label: 'Friday', webinar_link: 'https://event.webinarjam.com/k50r1k/register/n5l6rxa1p' },
];

async function main(): Promise<void> {
    if (!env.mongoUri || !env.mongoDbName) {
        throw new Error('MONGODB_URI and DB_NAME must be set in server/.env');
    }

    logger.info('=== Seed webinar batches - Marathi (12 time slots x Mon/Wed/Fri) ===');
    logger.info(`Mode: ${dryRun ? 'DRY RUN (no writes)' : 'LIVE'}`);
    logger.info(`Database: ${env.mongoDbName}`);

    await connect(`${env.mongoUri}/${env.mongoDbName}`);
    logger.info('Connected to MongoDB');

    const course = await Course.findOne({ title: TARGET_COURSE_TITLE, types: TARGET_COURSE_TYPE }).select('_id').lean();
    if (!course) throw new Error(`Target course not found: "${TARGET_COURSE_TITLE}" (${TARGET_COURSE_TYPE})`);
    const courseId = (course as any)._id;
    logger.info(`Target course: "${TARGET_COURSE_TITLE}" (${courseId})`);

    const existing = await Batch.findOne({ course_id: courseId, title: new RegExp(`^${TITLE_PREFIX.replace(/[()]/g, '\\$&')} -`) }).select('_id title').lean();
    if (existing) {
        throw new Error(
            `A batch already looks seeded for this course (e.g. "${(existing as any).title}", ${(existing as any)._id}) — ` +
            `this script does not merge into an existing run. Remove the existing batches first for a clean re-seed.`
        );
    }

    const startDate = new Date();
    const endDate = new Date(startDate);
    endDate.setFullYear(endDate.getFullYear() + 1);

    logger.info(`Batch window: ${startDate.toISOString().split('T')[0]} -> ${endDate.toISOString().split('T')[0]}, max_students=${MAX_STUDENTS}`);
    logger.info(`Plan: ${TIME_SLOTS.length} batches x ${WEEKDAYS.length} weekdays = ${TIME_SLOTS.length * WEEKDAYS.length} schedules\n`);

    for (const slot of TIME_SLOTS) {
        const startTime = formatHHMM(slot.startMinutes);
        let endMinutes = slot.startMinutes + SESSION_MINUTES;
        let endTime: string;
        let note = '';
        if (endMinutes >= 24 * 60) {
            endTime = '23:59';
            note = '  (capped at 23:59 — a 1-hour session would cross midnight, which the schema does not allow)';
        } else {
            endTime = formatHHMM(endMinutes);
        }

        logger.info(`[${TITLE_PREFIX} - ${slot.label}]  ${startTime}-${endTime}${note}`);
        for (const wd of WEEKDAYS) {
            logger.info(`    ${wd.label} (day_of_week=${wd.day_of_week}) -> ${wd.webinar_link}`);
        }
    }

    if (dryRun) {
        logger.info(`\nDRY RUN complete. Would create ${TIME_SLOTS.length} batches and ${TIME_SLOTS.length * WEEKDAYS.length} schedules. No writes performed.`);
        return;
    }

    let batchCount = 0;
    let scheduleCount = 0;

    for (const slot of TIME_SLOTS) {
        const startTime = formatHHMM(slot.startMinutes);
        const rawEndMinutes = slot.startMinutes + SESSION_MINUTES;
        const endTime = rawEndMinutes >= 24 * 60 ? '23:59' : formatHHMM(rawEndMinutes);

        const batch = await Batch.create({
            course_id: courseId,
            title: `${TITLE_PREFIX} - ${slot.label}`,
            start_date: startDate,
            end_date: endDate,
            max_students: MAX_STUDENTS,
        });
        batchCount++;

        const scheduleIds: string[] = [];
        for (const wd of WEEKDAYS) {
            const schedule = await BatchSchedule.create({
                batch_id: batch._id,
                day_of_week: wd.day_of_week,
                start_time: startTime,
                end_time: endTime,
                webinar_link: wd.webinar_link,
                webinar_link_mode: 'single',
            });
            scheduleIds.push(schedule._id.toString());
            scheduleCount++;
        }

        await Batch.updateOne({ _id: batch._id }, { $set: { schedule: scheduleIds } });
        logger.info(`Created batch "${batch.title}" (${batch._id}) with ${scheduleIds.length} schedules`);
    }

    logger.info(`\nDone. Created ${batchCount} batches, ${scheduleCount} schedules.`);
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
