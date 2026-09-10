/**
 * Seed the "Meditation" webinar schedule onto P101 Smart Care Prenatal Onwards
 * Program(Marathi), mirroring the webinar_schedules_for_students Meditation
 * section already on the English "P101 Smart Care Prenatal Onwards Program".
 *
 * Content (title + webinar link) comes from the "marathi" sheet of
 * "Courses & Links (1).xlsx" (Meditation block). Each material's SEND DATE is
 * copied VERBATIM from the matching material's webinar_schedule_date on the
 * English course — never retyped — so there is zero risk of a transcription
 * error in a real send date. Matching is by normalized title with a small
 * hand-checked alias table for spelling variants between the two sources
 * (e.g. "Uttrayan" / "Uttarayan", "for" / "of Happiness").
 *
 * Of the 40 rows in the Marathi sheet's Meditation block, 6 have no
 * corresponding material anywhere on the English course (they're all spring
 * festivals — Holi, Chaitra Navratri, Ram Navmi, Hanuman Jayanti, Buddha
 * Purnima, Women's Day — past where the English course's 40-week cycle
 * currently ends, 22 Feb 2027) and are deliberately EXCLUDED from
 * MARATHI_MEDITATION_MATERIALS below rather than guessed. See
 * UNMATCHED_MARATHI_TITLES for the record.
 *
 * Idempotent for the curriculum only: reuses an existing curriculum for the
 * target course if one exists. If a "Meditation" section already exists under
 * it, the script stops rather than merging — this is a one-shot seed for known
 * -empty state, not a merge tool.
 *
 * Usage (from repo root):
 *   pnpm exec cross-env DOTENV_CONFIG_PATH=server/.env tsx server/src/scripts/seed-webinar-meditation-section-marathi.ts --dry-run
 *   pnpm exec cross-env DOTENV_CONFIG_PATH=server/.env tsx server/src/scripts/seed-webinar-meditation-section-marathi.ts
 */

import 'dotenv/config';
import { connect, disconnect } from 'mongoose';
import { env } from '@/config/configurations';
import Course from '@/models/Courses/course.model';
import Curriculum from '@/models/Curriculum/curriculum.model';
import CurriculumSection from '@/models/Curriculum/curriculum_sections.model';
import CurriculumMaterial from '@/models/Curriculum/curriculum_materials.model';
import logger from '@/utils/logger';

const dryRun = process.argv.includes('--dry-run');

const SOURCE_COURSE_TITLE = 'P101 Smart Care Prenatal Onwards Program';
const SOURCE_COURSE_TYPE = 'webinar';
const TARGET_COURSE_TITLE = 'P101 Smart Care Prenatal Onwards Program(Marathi)';
const TARGET_COURSE_TYPE = 'live';
const SECTION_NAME = 'Meditation';

/**
 * Marathi sheet Meditation block: title + webinar link, transcribed verbatim
 * from Courses & Links (1).xlsx, "marathi" sheet. `enTitle` is the title to
 * look up on the SOURCE (English) course to copy its webinar_schedule_date —
 * an alias where the two sheets spell/word the same event differently.
 */
const MARATHI_MEDITATION_MATERIALS: { title: string; webinarLink: string; enTitle: string }[] = [
    { title: 'New year special - Candle gazing', webinarLink: 'https://event.webinarjam.com/k50r1k/register/z05k9luoy', enTitle: 'New Year Special - Candle Gazing' },
    { title: 'Uttrayan Special', webinarLink: 'https://event.webinarjam.com/k50r1k/register/g8oq0yazo', enTitle: 'Uttarayan Special' },
    { title: 'Vasant Panchami', webinarLink: 'https://event.webinarjam.com/k50r1k/register/ykz136t58', enTitle: 'Vasant Panchami Special' },
    { title: 'Republic day special - Maha Mritunjay japp 108 times', webinarLink: 'https://event.webinarjam.com/k50r1k/register/209omwuyv', enTitle: 'Republic Day Special - Maha Mritiyum jaap 108 times' },
    { title: 'Manah Shanti Part 1', webinarLink: 'https://event.webinarjam.com/k50r1k/register/3g085puxk', enTitle: 'Manah Shanti Part-1' },
    { title: 'Manah Shanti Part 2', webinarLink: 'https://event.webinarjam.com/k50r1k/register/93gp5yiwz', enTitle: 'Manah Shanti Part - 2' },
    { title: 'Mahashivratri special', webinarLink: 'https://event.webinarjam.com/k50r1k/register/0qg9m8cwv', enTitle: 'Shivratri Special' },
    { title: 'Yog Nidra', webinarLink: 'https://event.webinarjam.com/k50r1k/register/qwk7x5s89', enTitle: 'Yog Nindra Meditation' },
    { title: 'Gratitude meditaion', webinarLink: 'https://event.webinarjam.com/k50r1k/register/r0w4xgun8', enTitle: 'Gratitude meditaion' },
    { title: 'Get the life you want part 1', webinarLink: 'https://event.webinarjam.com/k50r1k/register/pkzlxvt34', enTitle: 'Get the life you want part 1' },
    { title: 'Get the life you want part 2', webinarLink: 'https://event.webinarjam.com/k50r1k/register/mrn2wmu00', enTitle: 'Get the life you want part 2' },
    { title: 'Omkar chanting with its importance - 108 times', webinarLink: 'https://event.webinarjam.com/k50r1k/register/wql8xwcqx', enTitle: 'Omkar chanting with its importance - 108 times' },
    { title: 'Powerful shiv mantra to remove negativity', webinarLink: 'https://event.webinarjam.com/k50r1k/register/pkzlxvt3v', enTitle: 'Powerful shiv mantra to remove negativity' },
    { title: 'Creativity for fathers day- card making', webinarLink: 'https://event.webinarjam.com/k50r1k/register/mrn2wmu0g', enTitle: 'Creativity for fathers day- card making' },
    { title: 'Lotus Meditation', webinarLink: 'https://event.webinarjam.com/k50r1k/register/6mnk54a9w', enTitle: 'Lotus Meditation' },
    { title: 'Garbha Sanskar -1', webinarLink: 'https://event.webinarjam.com/k50r1k/register/xwlq7ps2g', enTitle: 'Garbha Sanskar Part 1' },
    { title: 'Garbha Sanskar -2', webinarLink: 'https://event.webinarjam.com/k50r1k/register/llopkri17', enTitle: 'Garbha Sanskar -2' },
    { title: 'Rath yatra special', webinarLink: 'https://event.webinarjam.com/k50r1k/register/72mw5nhn6', enTitle: 'Rath yatra special' },
    { title: 'Chakra Meditation', webinarLink: 'https://event.webinarjam.com/k50r1k/register/4o8qz6b54', enTitle: 'Chakra Meditation' },
    { title: 'Shravan special - Shivji', webinarLink: 'https://event.webinarjam.com/k50r1k/register/v8nox1a13', enTitle: 'Shravan special - Shivji' },
    { title: 'Hypnosis for birthing by Anna Thompson', webinarLink: 'https://event.webinarjam.com/k50r1k/register/n5l6rxa8o', enTitle: 'Hypnosis For Birth' },
    { title: 'Independence day art and music', webinarLink: 'https://event.webinarjam.com/k50r1k/register/5n815layg', enTitle: 'Independence day art and music' },
    { title: 'Tulsidas Jayanti /Hanuman Chalisa', webinarLink: 'https://event.webinarjam.com/k50r1k/register/z05k9lu05', enTitle: 'Tulsidas Jayanti /Hanuman Chalisa' },
    { title: 'Gayatri Jayanti - Gayatri mantra 108 times with its importance', webinarLink: 'https://event.webinarjam.com/k50r1k/register/g8oq0ya2y', enTitle: 'Gayatri Jayanti - Gayatri mantra 108 times with its importance' },
    { title: 'Janmashtmi special - Krishna dhun and bhajan', webinarLink: 'https://event.webinarjam.com/k50r1k/register/ykz136twm', enTitle: 'Janmashtmi special' },
    { title: 'Ganesh Chaturthi', webinarLink: 'https://event.webinarjam.com/k50r1k/register/209omwu2q', enTitle: 'Ganesh Chaturthi' },
    { title: 'Vishwakarma Jayanti Special - 17 sep', webinarLink: 'https://event.webinarjam.com/k50r1k/register/3g085puqr', enTitle: 'Vishwakarma Jayanti Special' },
    { title: 'Navratri special spiritual session', webinarLink: 'https://event.webinarjam.com/k50r1k/register/93gp5yi26', enTitle: 'Navratri special spiritual session' },
    { title: 'Sharad Purnima-Gayatri mantra 108 times with its importance', webinarLink: 'https://event.webinarjam.com/k50r1k/register/0qg9m8cyl', enTitle: 'Sharad Purnima-Gayatri mantra 108 times with its importance' },
    { title: 'Karwa Chauth Special', webinarLink: 'https://event.webinarjam.com/k50r1k/register/o1zxv7anw', enTitle: 'Karwa Chauth Special' },
    { title: 'Diwali special-Laxmi mantra', webinarLink: 'https://event.webinarjam.com/k50r1k/register/8wgr5zs2y', enTitle: 'Diwali special  Laxmi ma meditation' },
    { title: 'Diwali special-Vishnu mantra for fortune and good luck', webinarLink: 'https://event.webinarjam.com/k50r1k/register/qwk7x5s78', enTitle: 'Diwali special-Vishnu mantra for fortune and good luck' },
    { title: 'Positive Pregnancy Affirmation', webinarLink: 'https://event.webinarjam.com/k50r1k/register/13q0m1i6k', enTitle: 'Positive Pregnancy Affirmation' },
    { title: 'Hypnosis for Happiness', webinarLink: 'https://event.webinarjam.com/k50r1k/register/r0w4xgun2', enTitle: 'Hypnosis of Happiness' },
];

/** Marathi sheet rows with no counterpart anywhere on the English course — excluded above, kept here for the record. */
const UNMATCHED_MARATHI_TITLES = [
    'Holi special - Vishnu sahastra jaap',
    'Womens Day Special',
    'Chaitra navratri special - The most powerful Durga mantra',
    'Ram navmi',
    'Hanuman jayanti special - Hanuman chalisa, Bajarang baan',
    'Buddha Purnima special',
];

const normalizeTitle = (s: string): string => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

async function main(): Promise<void> {
    if (!env.mongoUri || !env.mongoDbName) {
        throw new Error('MONGODB_URI and DB_NAME must be set in server/.env');
    }

    logger.info('=== Seed webinar Meditation section (Marathi) ===');
    logger.info(`Mode: ${dryRun ? 'DRY RUN (no writes)' : 'LIVE'}`);
    logger.info(`Database: ${env.mongoDbName}`);
    logger.info(`Excluded (no English counterpart): ${UNMATCHED_MARATHI_TITLES.length} — ${UNMATCHED_MARATHI_TITLES.join(', ')}`);

    await connect(`${env.mongoUri}/${env.mongoDbName}`);
    logger.info('Connected to MongoDB');

    // ---- Resolve source (English course) --------------------------------------
    const sourceCourse = await Course.findOne({ title: SOURCE_COURSE_TITLE, types: SOURCE_COURSE_TYPE }).select('_id').lean();
    if (!sourceCourse) throw new Error(`Source course not found: "${SOURCE_COURSE_TITLE}" (${SOURCE_COURSE_TYPE})`);

    const sourceCurriculum = await Curriculum.findOne({ course_id: (sourceCourse as any)._id }).select('_id').lean();
    if (!sourceCurriculum) throw new Error(`Source course has no curriculum: ${(sourceCourse as any)._id}`);

    const sourceSection = await CurriculumSection.findOne({ curriculum_id: (sourceCurriculum as any)._id, name: SECTION_NAME })
        .select('_id')
        .lean();
    if (!sourceSection) throw new Error(`Source curriculum has no "${SECTION_NAME}" section`);

    const sourceMaterials = await CurriculumMaterial.find({ section_id: (sourceSection as any)._id })
        .select('title webinar_schedule_date')
        .lean();
    logger.info(`Source: found ${sourceMaterials.length} materials in "${SECTION_NAME}" on "${SOURCE_COURSE_TITLE}"`);

    // Normalized-title -> earliest webinar_schedule_date among matches (handles the
    // English course's own same-date duplicate rows without caring which one wins).
    const sourceByNormTitle = new Map<string, Date>();
    for (const m of sourceMaterials as any[]) {
        if (!m.webinar_schedule_date) continue;
        const key = normalizeTitle(m.title);
        const existing = sourceByNormTitle.get(key);
        const candidate = new Date(m.webinar_schedule_date);
        if (!existing || candidate < existing) sourceByNormTitle.set(key, candidate);
    }

    // ---- Resolve target course --------------------------------------------------
    const targetCourse = await Course.findOne({ title: TARGET_COURSE_TITLE, types: TARGET_COURSE_TYPE }).select('_id').lean();
    if (!targetCourse) throw new Error(`Target course not found: "${TARGET_COURSE_TITLE}" (${TARGET_COURSE_TYPE})`);
    const targetCourseId = (targetCourse as any)._id;
    logger.info(`Target course: "${TARGET_COURSE_TITLE}" (${targetCourseId})`);

    // ---- Resolve each Marathi material's schedule date against the live source --
    type PlannedMaterial = { title: string; webinar_link: string; webinar_schedule_date: Date; material_order: number };
    const planned: PlannedMaterial[] = [];
    const unresolved: string[] = [];

    MARATHI_MEDITATION_MATERIALS.forEach((row, index) => {
        const date = sourceByNormTitle.get(normalizeTitle(row.enTitle));
        if (!date) {
            unresolved.push(`"${row.title}" -> expected English title "${row.enTitle}" not found on source course`);
            return;
        }
        planned.push({
            title: row.title,
            webinar_link: row.webinarLink,
            webinar_schedule_date: date,
            material_order: index + 1,
        });
    });

    if (unresolved.length > 0) {
        logger.error(`${unresolved.length} material(s) could not be resolved against the live English course — stopping without writing anything:`);
        for (const line of unresolved) logger.error(`  - ${line}`);
        throw new Error('Unresolved materials — see errors above. The English course content changed since this script was written; update the alias table before proceeding.');
    }

    logger.info(`Resolved all ${planned.length} materials to a webinar link and schedule date (copied verbatim from the English course):`);
    for (const p of planned) {
        logger.info(`  [${p.material_order}] "${p.title}" -> ${p.webinar_link}  (schedule_date UTC: ${p.webinar_schedule_date.toISOString()})`);
    }

    if (dryRun) {
        logger.info(`\nDRY RUN complete. Would create 1 curriculum (or reuse an existing one), 1 "${SECTION_NAME}" section, and ${planned.length} materials. No writes performed.`);
        return;
    }

    // ---- Curriculum: reuse or create --------------------------------------------
    let curriculum = await Curriculum.findOne({ course_id: targetCourseId });
    if (curriculum) {
        logger.info(`Reusing existing curriculum "${curriculum.name}" (${curriculum._id})`);
    } else {
        curriculum = await Curriculum.create({
            course_id: targetCourseId,
            name: TARGET_COURSE_TITLE,
            sections: [],
            sections_count: 0,
        });
        logger.info(`Created curriculum "${curriculum.name}" (${curriculum._id})`);

        await Course.updateOne({ _id: targetCourseId }, { $addToSet: { curriculums: curriculum._id } });
    }

    // ---- Section: must not already exist ----------------------------------------
    const existingSection = await CurriculumSection.findOne({ curriculum_id: curriculum._id, name: SECTION_NAME });
    if (existingSection) {
        throw new Error(
            `A "${SECTION_NAME}" section already exists under this curriculum (${existingSection._id}) — ` +
            `this script does not merge into an existing run. Delete it first for a clean re-seed.`
        );
    }

    const section = await CurriculumSection.create({
        curriculum_id: curriculum._id,
        name: SECTION_NAME,
        section_order: (curriculum.sections?.length || 0) + 1,
        is_prerequisite: false,
        materials: [],
        display: 'all',
        automation: true,
        automation_type: 'webinar_schedules_for_students',
    });
    logger.info(`Created section "${section.name}" (${section._id}) with automation_type=webinar_schedules_for_students`);

    // ---- Materials -----------------------------------------------------------------
    const materialIds: string[] = [];
    for (const p of planned) {
        const material = await CurriculumMaterial.create({
            section_id: section._id,
            title: p.title,
            type: 'other',
            is_required: false,
            material_order: p.material_order,
            display: 'all',
            automate: false,
            webinar_link: p.webinar_link,
            webinar_link_mode: 'single',
            webinar_schedule_type: 'date',
            webinar_schedule_date: p.webinar_schedule_date,
            webinar_schedule_days: [],
        });
        materialIds.push(material._id.toString());
    }
    logger.info(`Created ${materialIds.length} materials`);

    await CurriculumSection.updateOne({ _id: section._id }, { $set: { materials: materialIds } });

    await Curriculum.updateOne(
        { _id: curriculum._id },
        { $addToSet: { sections: section._id }, $set: { sections_count: (curriculum.sections?.length || 0) + 1 } }
    );

    logger.info(`\nDone. Curriculum ${curriculum._id}, section ${section._id}, ${materialIds.length} materials created.`);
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
