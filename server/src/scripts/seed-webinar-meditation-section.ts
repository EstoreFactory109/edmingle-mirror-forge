/**
 * Seed the "Meditation" webinar schedule onto P101 Smart Care Prenatal Onwards
 * Program, mirroring the equivalent video_schedules_for_trainers Meditation
 * section on the live-type "P101 Smart Care Prenatal Program" course.
 *
 * For every material in the source Meditation section, this creates a matching
 * material on the target course using the NEW webinar_schedules_for_students
 * automation: the YouTube link is replaced with the matched webinar
 * registration link (from Courses & Links.xlsx), and the send date is copied
 * VERBATIM from the source material's schedule_date — never retyped — so there
 * is zero risk of a transcription error in a real send date. Only the video-id
 * -> webinar-link lookup below is hand-transcribed (short opaque strings, not
 * dates), and is cross-checked against the source material count before any
 * write happens.
 *
 * Idempotent for the curriculum only: reuses an existing curriculum for the
 * target course if one exists. If a "Meditation" section already exists under
 * it, the script stops rather than merging — this is a one-shot seed for known
 * -empty state, not a merge tool.
 *
 * Usage (from repo root):
 *   pnpm seed:webinar-meditation-section:dry-run
 *   pnpm seed:webinar-meditation-section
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

const SOURCE_COURSE_TITLE = 'P101 Smart Care Prenatal Program';
const SOURCE_COURSE_TYPE = 'live';
const TARGET_COURSE_TITLE = 'P101 Smart Care Prenatal Onwards Program';
const TARGET_COURSE_TYPE = 'webinar';
const SECTION_NAME = 'Meditation';

const WEBINAR_BASE = 'https://event.webinarjam.com/k50r1k/register';

/**
 * YouTube video id -> webinar link suffix, transcribed from Courses & Links.xlsx
 * (Prenatal sheet, Meditation category). Every source material's video id must
 * resolve here — the script errors out if one doesn't, rather than skipping it.
 */
const VIDEO_ID_TO_WEBINAR_SUFFIX: Record<string, string> = {
    q5sRZItYW8s: '3g085puk', // New year special - Candle gazing
    v2H_uCJYEWQ: '93gp5yiz', // Uttrayan Special
    H8rVrNELSAk: '8wgr5zsm', // Manah Shanti Part 1
    JaXDnKeWuGk: 'qwk7x5s9', // Manah Shanti Part 2
    lK9QesssGoA: 'xwlq7psmx', // Gratitude meditaion
    vxbcUAU6UQs: 'llopkriyx', // Get the life you want part 1
    mRMojg7zlT4: '72mw5nh7l', // Get the life you want part 2
    trsQPayajkE: 'v8nox1av4', // Omkar chanting with its importance - 108 times
    'v-YH009Nggk': '5n815la3q', // Powerful shiv mantra to remove negativity
    IFE8wnORkZg: 'z05k9luxy', // Creativity for fathers day- card making
    Lxkwcy9pkNw: 'g8oq0yaxo', // Lotus Meditation
    L09kB7h7mG0: 'ykz136tq8', // Garbha Sanskar -1
    Ic1bpZyxmTo: '209omwumv', // Garbha Sanskar -2
    hXjF2ZA6iFY: '3g085pulk', // Rath yatra special
    '53SNLI6exrI': '93gp5yigz', // Chakra Meditation
    'a-lZG7OJ5qQ': '0qg9m8c8v', // Shravan special - Shivji
    FUbMQcye3HM: 'o1zxv7awk', // Hypnosis for birthing by Anna Thompson
    ojcd6sYgGhU: '8wgr5zsnm', // Independence day art and music
    KBGptr6PCkU: 'qwk7x5s69', // Tulsidas Jayanti /Hanuman Chalisa
    LfrLbrBVdiU: '13q0m1ipr', // Gayatri Jayanti - Gayatri mantra 108 times
    '-a_Ed17ZMYc': 'k50r1kaz6', // Janmashtmi special - Krishna dhun and bhajan
    '6bhxRTi0oX8': 'wql8xwc4o', // Ganesh Chaturthi
    AmRhenzoLHw: 'r0w4xgu88', // Vishwakarma Jayanti Special
    tygGyvdgHJQ: 'pkzlxvtm4', // Navratri special spiritual session
    MQqedDwM1aU: 'mrn2wmuz0', // Sharad Purnima-Gayatri mantra 108 times
    _bMVWx6AbRY: '6mnk54a0g', // Karwa Chauth Special
    RwNu2Iz1cSY: 'xwlq7pslx', // Diwali special-Laxmi mantra
    eirgo3uo6Cg: 'llopkrimx', // Diwali special-Vishnu mantra for fortune and good luck
    ZoE5EvQCNMo: '72mw5nhml', // Positive Pregnancy Affirmation
    PmrmhY7v4A8: 'r0w4xguv8', // Yog Nidra
    _opmRJYNE1o: 'o1zxv7ak', // Republic day special - Maha Mritunjay japp 108 times
};

function extractYoutubeId(url: string | undefined | null): string {
    if (!url) return '';
    const m = url.match(/(?:youtu\.be\/|v=)([A-Za-z0-9_-]{6,})/);
    return m ? m[1] : url.trim();
}

async function main(): Promise<void> {
    if (!env.mongoUri || !env.mongoDbName) {
        throw new Error('MONGODB_URI and DB_NAME must be set in server/.env');
    }

    logger.info('=== Seed webinar Meditation section ===');
    logger.info(`Mode: ${dryRun ? 'DRY RUN (no writes)' : 'LIVE'}`);
    logger.info(`Database: ${env.mongoDbName}`);

    await connect(`${env.mongoUri}/${env.mongoDbName}`);
    logger.info('Connected to MongoDB');

    // ---- Resolve source ------------------------------------------------------
    const sourceCourse = await Course.findOne({ title: SOURCE_COURSE_TITLE, types: SOURCE_COURSE_TYPE }).select('_id').lean();
    if (!sourceCourse) throw new Error(`Source course not found: "${SOURCE_COURSE_TITLE}" (${SOURCE_COURSE_TYPE})`);

    const sourceCurriculum = await Curriculum.findOne({ course_id: (sourceCourse as any)._id }).select('_id').lean();
    if (!sourceCurriculum) throw new Error(`Source course has no curriculum: ${(sourceCourse as any)._id}`);

    const sourceSection = await CurriculumSection.findOne({ curriculum_id: (sourceCurriculum as any)._id, name: SECTION_NAME })
        .select('_id')
        .lean();
    if (!sourceSection) throw new Error(`Source curriculum has no "${SECTION_NAME}" section`);

    const sourceMaterials = await CurriculumMaterial.find({ section_id: (sourceSection as any)._id })
        .select('title url schedule_date')
        .sort({ material_order: 1 })
        .lean();

    if (sourceMaterials.length === 0) throw new Error('Source Meditation section has no materials — nothing to seed');
    logger.info(`Source: found ${sourceMaterials.length} materials in "${SECTION_NAME}" on "${SOURCE_COURSE_TITLE}"`);

    // ---- Resolve target course ------------------------------------------------
    const targetCourse = await Course.findOne({ title: TARGET_COURSE_TITLE, types: TARGET_COURSE_TYPE }).select('_id').lean();
    if (!targetCourse) throw new Error(`Target course not found: "${TARGET_COURSE_TITLE}" (${TARGET_COURSE_TYPE})`);
    const targetCourseId = (targetCourse as any)._id;
    logger.info(`Target course: "${TARGET_COURSE_TITLE}" (${targetCourseId})`);

    // ---- Build the new-material payload, resolving each webinar link ---------
    type PlannedMaterial = {
        title: string;
        webinar_link: string;
        webinar_schedule_date: Date;
        material_order: number;
    };

    const planned: PlannedMaterial[] = [];
    const unmatched: string[] = [];

    sourceMaterials.forEach((m: any, index: number) => {
        const videoId = extractYoutubeId(m.url);
        const suffix = VIDEO_ID_TO_WEBINAR_SUFFIX[videoId];
        if (!suffix) {
            unmatched.push(`"${m.title}" (video id: ${videoId || '(none)'}, url: ${m.url || '(none)'})`);
            return;
        }
        if (!m.schedule_date) {
            unmatched.push(`"${m.title}" has no schedule_date on the source material`);
            return;
        }
        planned.push({
            title: m.title,
            webinar_link: `${WEBINAR_BASE}/${suffix}`,
            webinar_schedule_date: m.schedule_date,
            material_order: index + 1,
        });
    });

    if (unmatched.length > 0) {
        logger.error(`${unmatched.length} source material(s) could not be resolved — stopping without writing anything:`);
        for (const line of unmatched) logger.error(`  - ${line}`);
        throw new Error('Unresolved source materials — see errors above. This means the source data changed since this script was written; do not proceed without updating the lookup table.');
    }

    logger.info(`Resolved all ${planned.length} materials to a webinar link and schedule date:`);
    for (const p of planned) {
        const istDate = new Date(p.webinar_schedule_date).toISOString();
        logger.info(`  [${p.material_order}] "${p.title}" -> ${p.webinar_link}  (schedule_date UTC: ${istDate})`);
    }

    if (dryRun) {
        logger.info(`\nDRY RUN complete. Would create 1 curriculum (or reuse an existing one), 1 "${SECTION_NAME}" section, and ${planned.length} materials. No writes performed.`);
        return;
    }

    // ---- Curriculum: reuse or create ------------------------------------------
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
    }

    // ---- Section: must not already exist ---------------------------------------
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

    // ---- Materials ---------------------------------------------------------------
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
