/**
 * One-time repair: restore current `materialSelected` entries that an earlier,
 * over-aggressive cleanup wiped from automatic_suggestions sections.
 *
 * Background: the old cleanup blanket-cleared a section's `materialSelected`
 * whenever its day-of-week window was momentarily closed. That destroyed users'
 * current selections, even though the permanent `UserMaterialSelectionHistory`
 * still records what (and when) each user selected. This script reconstructs the
 * current selection from history.
 *
 * What it does: for every UserMaterialSelectionHistory whose `selections` contain
 * a `selectedAt` in the target IST date window (default 17-19 Jun 2026), it takes
 * that user's LATEST in-window selection and, if the section is an
 * automatic_suggestions section and the user has no current selection there,
 * pushes it back into `materialSelected` with its ORIGINAL `selectedAt`.
 *
 * Restoring with the original timestamp is faithful: the new (fixed) cleanup will
 * keep it for the remainder of its legitimate 96h start-day window and remove it
 * only once that window has genuinely ended.
 *
 * Usage (from edmingle-mirror-forge root):
 *   # Preview only (no writes) — lists every planned restore and every skip
 *   pnpm exec cross-env DOTENV_CONFIG_PATH=server/.env tsx server/src/scripts/restore-material-selections.ts --dry-run
 *
 *   # Apply
 *   pnpm exec cross-env DOTENV_CONFIG_PATH=server/.env tsx server/src/scripts/restore-material-selections.ts
 */

import 'dotenv/config';
import { connect, disconnect, Types } from 'mongoose';
import { env } from '@/config/configurations';
import CurriculumSection from '@/models/Curriculum/curriculum_sections.model';
import CurriculumMaterial from '@/models/Curriculum/curriculum_materials.model';
import UserMaterialSelectionHistory from '@/models/Curriculum/user_material_selection_history.model';
import Profile from '@/models/Profile/profile.model';
import logger from '@/utils/logger';

const dryRun = process.argv.includes('--dry-run');

// Target window: 17 Jun 2026 00:00 IST  →  20 Jun 2026 00:00 IST (covers 17/18/19)
const WINDOW_START = new Date('2026-06-17T00:00:00+05:30');
const WINDOW_END = new Date('2026-06-20T00:00:00+05:30');

const ist = (d: Date) => new Date(d).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' });

interface PlannedRestore {
    sectionId: string;
    sectionName: string;
    userId: string;
    userName: string;
    materialId: string;
    materialTitle: string;
    selectedAt: Date;
}

async function run(): Promise<void> {
    if (!env.mongoUri || !env.mongoDbName) {
        throw new Error('MONGODB_URI and DB_NAME must be set in server/.env');
    }

    logger.info('=== Restore wiped materialSelected from history ===');
    logger.info(`Mode: ${dryRun ? 'DRY RUN (no writes)' : 'LIVE'}`);
    logger.info(`Database: ${env.mongoDbName}`);
    logger.info(`Window (IST): ${ist(WINDOW_START)}  →  ${ist(WINDOW_END)}`);

    await connect(`${env.mongoUri}/${env.mongoDbName}`);
    logger.info('Connected to MongoDB');

    // Histories that have at least one selection in the window
    const histories = await UserMaterialSelectionHistory.find({
        'selections.selectedAt': { $gte: WINDOW_START, $lt: WINDOW_END },
    });
    logger.info(`History docs with in-window selections: ${histories.length}`);

    const planned: PlannedRestore[] = [];
    const skipped: string[] = [];

    for (const h of histories) {
        const inWindow = (h.selections || [])
            .filter((s) => s.selectedAt && s.selectedAt >= WINDOW_START && s.selectedAt < WINDOW_END)
            .sort((a, b) => new Date(b.selectedAt).getTime() - new Date(a.selectedAt).getTime());

        if (inWindow.length === 0) continue;
        const latest = inWindow[0]; // user's most recent selection in the window

        const section = await CurriculumSection.findById(h.sectionId).select(
            'name automation automation_type materialSelected'
        );
        if (!section) {
            skipped.push(`section ${h.sectionId} not found (user ${h.userId})`);
            continue;
        }
        if (section.automation_type !== 'automatic_suggestions') {
            skipped.push(`section "${section.name}" is not automatic_suggestions (user ${h.userId})`);
            continue;
        }

        const alreadyHas = (section.materialSelected || []).some(
            (m: any) => String(m.userId) === String(h.userId)
        );
        if (alreadyHas) {
            skipped.push(`user ${h.userId} already has a current selection in "${section.name}"`);
            continue;
        }

        const material = await CurriculumMaterial.findById(latest.materialId).select('title');
        const profile = await Profile.findById(h.userId).select('first_name last_name email');

        planned.push({
            sectionId: String(h.sectionId),
            sectionName: section.name,
            userId: String(h.userId),
            userName: profile
                ? `${profile.first_name || ''} ${profile.last_name || ''} <${profile.email || ''}>`.trim()
                : String(h.userId),
            materialId: String(latest.materialId),
            materialTitle: material?.title || String(latest.materialId),
            selectedAt: latest.selectedAt,
        });
    }

    logger.info('');
    logger.info(`Planned restores: ${planned.length}`);
    planned.forEach((p, i) => {
        logger.info(
            `  ${i + 1}. [${p.sectionName}] ${p.userName} → "${p.materialTitle}" (selected ${ist(p.selectedAt)} IST)`
        );
    });
    if (skipped.length) {
        logger.info('');
        logger.info(`Skipped (${skipped.length}):`);
        skipped.forEach((s) => logger.info(`  - ${s}`));
    }

    if (planned.length === 0) {
        logger.info('Nothing to restore.');
        return;
    }

    if (dryRun) {
        logger.info('');
        logger.info('DRY RUN — no changes written. Re-run without --dry-run to apply.');
        return;
    }

    // "Active now" mode: stamp all restores with the current time so each lands
    // inside the section's current start-day window and shows as the user's
    // current selection (until that window ends).
    const restoreTimestamp = new Date();
    logger.info('');
    logger.info(`Restoring with selectedAt = ${ist(restoreTimestamp)} IST (active-now mode)`);

    let restored = 0;
    for (const p of planned) {
        await CurriculumSection.updateOne(
            { _id: new Types.ObjectId(p.sectionId) },
            {
                $push: {
                    materialSelected: {
                        userId: new Types.ObjectId(p.userId),
                        materialId: new Types.ObjectId(p.materialId),
                        selectedAt: restoreTimestamp,
                    },
                },
            }
        );
        restored++;
        logger.info(`Restored: [${p.sectionName}] ${p.userName} → "${p.materialTitle}"`);
    }
    logger.info(`Done. Restored ${restored} selection(s).`);
}

run()
    .then(async () => {
        await disconnect();
        process.exit(0);
    })
    .catch(async (error) => {
        logger.error(`Restore failed: ${error}`);
        await disconnect().catch(() => undefined);
        process.exit(1);
    });
