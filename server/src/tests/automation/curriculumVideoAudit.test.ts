import { describe, test, expect, beforeAll, afterAll } from 'vitest';
import mongoose from 'mongoose';
import { env } from '@/config/configurations';
import CurriculumMaterial from '@/models/Curriculum/curriculum_materials.model';
import CurriculumSection from '@/models/Curriculum/curriculum_sections.model';
import Curriculum from '@/models/Curriculum/curriculum.model';
import Course from '@/models/Courses/course.model';
import { auditVideoMaterials, isYoutubeUrl, type DeadVideoMaterial } from '@/utils/youtubeUtils';
import { createBrowserEmbedChecker } from '@/utils/youtubeEmbedCheck';

/**
 * LIVE data-integrity audit — opt-in, NOT part of the per-commit deploy gate.
 * Skipped unless RUN_VIDEO_AUDIT=1 (and a MONGODB_URI is set).
 *
 *   RUN_VIDEO_AUDIT=1 MONGODB_URI=… DB_NAME=… npx vitest run \
 *     server/src/tests/automation/curriculumVideoAudit.test.ts
 *
 * Two classes of problem:
 *   • Region-INDEPENDENT (oEmbed): deleted / missing / malformed URL. Reliable
 *     from any runner or timezone — these ALWAYS fail the audit.
 *   • Embedding/region (real headless embed): also catches embedding-disabled,
 *     BUT YouTube enforces embedding/availability by the viewer's IP region, so
 *     this is only trustworthy when run from the SAME region as your users (your
 *     IST server). Set AUDIT_STRICT_EMBED=1 there to make these fail too; left
 *     unset (e.g. on a US CI runner) they are reported but don't fail the build,
 *     so a region-restricted-but-fine video isn't a false alarm.
 */
const ENABLED = process.env.RUN_VIDEO_AUDIT === '1' && !!env.mongoUri;
const STRICT_EMBED = process.env.AUDIT_STRICT_EMBED === '1';

const key = (v: unknown) => String(v ?? '');

describe.skipIf(!ENABLED)('LIVE: curriculum video materials are all playable', () => {
    beforeAll(async () => {
        await mongoose.connect(`${env.mongoUri}/${env.mongoDbName}`);
    });
    afterAll(async () => {
        await mongoose.disconnect();
    });

    test(
        'curriculum video URLs are valid and playable',
        async () => {
            const materials = await CurriculumMaterial.find({ type: 'video' })
                .select('_id title type url section_id')
                .lean();

            // 1) Region-independent (oEmbed metadata): deleted / missing / malformed.
            const hardDead = await auditVideoMaterials(materials as any);
            const hardIds = new Set(hardDead.map((d) => d.id));

            // 2) Embedding/region: load the real embed for the youtube materials that
            //    PASSED the metadata check. Only meaningful when run in-region.
            const candidates = (materials as any[]).filter(
                (m) => m.url && isYoutubeUrl(m.url) && !hardIds.has(key(m._id)),
            );
            const checker = await createBrowserEmbedChecker();
            let embedDead: DeadVideoMaterial[];
            try {
                embedDead = await auditVideoMaterials(candidates, checker.isAvailable);
            } finally {
                await checker.close();
            }

            // ---- enrich flagged materials with Course → Curriculum → Section ----
            const allDead = [...hardDead, ...embedDead];
            const materialById = new Map((materials as any[]).map((m) => [key(m._id), m]));
            const sectionIds = [...new Set(allDead.map((d) => key(materialById.get(d.id)?.section_id)).filter(Boolean))];
            const sections = await CurriculumSection.find({ _id: { $in: sectionIds } }).select('_id name curriculum_id').lean();
            const sectionById = new Map(sections.map((s: any) => [key(s._id), s]));
            const curriculumIds = [...new Set(sections.map((s: any) => key(s.curriculum_id)).filter(Boolean))];
            const curricula = await Curriculum.find({ _id: { $in: curriculumIds } }).select('_id name course_id').lean();
            const curriculumById = new Map(curricula.map((c: any) => [key(c._id), c]));
            const courseIds = [...new Set(curricula.map((c: any) => key(c.course_id)).filter(Boolean))];
            const courses = await Course.find({ _id: { $in: courseIds } }).select('_id title').lean();
            const courseById = new Map(courses.map((c: any) => [key(c._id), c]));

            const fmt = (d: DeadVideoMaterial) => {
                const s = sectionById.get(key(materialById.get(d.id)?.section_id));
                const c = s ? curriculumById.get(key((s as any).curriculum_id)) : undefined;
                const co = c ? courseById.get(key((c as any).course_id)) : undefined;
                return [
                    `  • Course:     ${(co as any)?.title ?? '(unknown course)'}`,
                    `    Section:    ${(s as any)?.name ?? '(unknown section)'}`,
                    `    Material:   ${d.title ?? '(untitled)'}  [${d.reason}]`,
                    `    URL:        ${d.url ?? '(none)'}`,
                    `    Material ID: ${d.id}`,
                ].join('\n');
            };

            console.log(
                `\n[video-audit] TZ=${process.env.TZ ?? '(system)'}  STRICT_EMBED=${STRICT_EMBED}  total videos=${materials.length}`,
            );
            if (embedDead.length) {
                console.log(
                    `\n[video-audit] Embedding/region check flagged ${embedDead.length} ` +
                    `(trust ONLY if this ran from your users' region / IST server):\n\n${embedDead.map(fmt).join('\n\n')}`,
                );
            }

            // Hard failures always fail. Embedding/region failures fail only when trusted.
            const failures = STRICT_EMBED ? allDead : hardDead;
            if (failures.length) {
                throw new Error(
                    `${failures.length} curriculum video material(s) not playable for students` +
                    `${STRICT_EMBED ? '' : ' (region-independent: deleted / missing URL)'}:\n\n` +
                    failures.map(fmt).join('\n\n'),
                );
            }
            expect(failures).toEqual([]);
        },
        // Generous timeout: a headless-browser embed load per video material.
        900_000,
    );
});
