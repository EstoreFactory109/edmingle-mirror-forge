import CurriculumMaterial from '@/models/Curriculum/curriculum_materials.model';
import CurriculumSection from '@/models/Curriculum/curriculum_sections.model';
import Curriculum from '@/models/Curriculum/curriculum.model';
import Course from '@/models/Courses/course.model';
import {
    auditVideoMaterials,
    isYoutubeVideoAvailable,
    type DeadVideoMaterial,
} from '@/utils/youtubeUtils';

const key = (v: unknown) => String(v ?? '');

export type AuditItemStatus = 'deleted_or_private' | 'missing_url' | 'malformed_url';

export interface AuditItem {
    materialId: string;
    title: string;
    course: string;
    curriculum: string;
    section: string;
    url: string | null;
    status: AuditItemStatus;
    detail: string; // plain-English explanation
}

export interface VideoAuditResult {
    totalVideos: number;
    okCount: number;
    brokenItems: AuditItem[];
    // We deliberately do NOT auto-detect "embedding disabled": a headless-browser
    // check disagreed with the real player (false positives on working videos),
    // so it's not trustworthy. This note tells the reader how to check that case.
    embeddingNote: string;
}

export interface AuditProgress {
    phase: 'links' | 'done';
    checked: number;
    total: number;
}

const PLAIN_ENGLISH: Record<AuditItemStatus, string> = {
    deleted_or_private: 'This video link no longer works on YouTube — the video was deleted, made private, or the link is wrong. Students see "Video unavailable".',
    missing_url: 'This lesson has no video link set at all, so there is nothing for students to play.',
    malformed_url: 'The saved link is not a valid video URL, so the player cannot load it.',
};

const EMBEDDING_NOTE =
    'This report checks whether each video link works on YouTube (it reliably finds deleted, private, missing, ' +
    'or wrong links). It does NOT try to auto-detect "embedding disabled" videos, because automated browser ' +
    'checks gave false alarms on videos that actually play. To confirm a specific video, click the Play button ' +
    'next to it in the admin curriculum — that uses the real player, exactly what students see.';

/**
 * Curriculum video health check — link validity only (reliable everywhere).
 * Finds deleted / private / missing / malformed video links via YouTube oEmbed.
 */
export const runVideoAudit = async (onProgress?: (p: AuditProgress) => void): Promise<VideoAuditResult> => {
    const materials = await CurriculumMaterial.find({ type: 'video' })
        .select('_id title type url section_id')
        .lean();

    // ---- location lookups (Course → Curriculum → Section) ----
    const sectionIds = [...new Set(materials.map((m: any) => key(m.section_id)).filter(Boolean))];
    const sections = await CurriculumSection.find({ _id: { $in: sectionIds } }).select('_id name curriculum_id').lean();
    const sectionById = new Map(sections.map((s: any) => [key(s._id), s]));
    const curriculumIds = [...new Set(sections.map((s: any) => key(s.curriculum_id)).filter(Boolean))];
    const curricula = await Curriculum.find({ _id: { $in: curriculumIds } }).select('_id name course_id').lean();
    const curriculumById = new Map(curricula.map((c: any) => [key(c._id), c]));
    const courseIds = [...new Set(curricula.map((c: any) => key(c.course_id)).filter(Boolean))];
    const courses = await Course.find({ _id: { $in: courseIds } }).select('_id title').lean();
    const courseById = new Map(courses.map((c: any) => [key(c._id), c]));
    const materialById = new Map(materials.map((m: any) => [key(m._id), m]));

    const locate = (materialId: string) => {
        const s = sectionById.get(key(materialById.get(materialId)?.section_id));
        const c = s ? curriculumById.get(key((s as any).curriculum_id)) : undefined;
        const co = c ? courseById.get(key((c as any).course_id)) : undefined;
        return {
            course: (co as any)?.title ?? '(unknown course)',
            curriculum: (c as any)?.name ?? '(unknown curriculum)',
            section: (s as any)?.name ?? '(unknown section)',
        };
    };

    const total = materials.length;
    let checked = 0;

    // ---- Link check (oEmbed): deleted / private / missing / malformed ----
    const linkDead: DeadVideoMaterial[] = await auditVideoMaterials(materials as any, async (url) => {
        const ok = await isYoutubeVideoAvailable(url);
        checked += 1;
        onProgress?.({ phase: 'links', checked, total });
        return ok ? { ok: true } : { ok: false, reason: 'youtube video unavailable' };
    });

    const statusFromReason = (reason: string): AuditItemStatus =>
        reason === 'missing url' ? 'missing_url' : reason === 'malformed url' ? 'malformed_url' : 'deleted_or_private';

    const brokenItems: AuditItem[] = linkDead.map((d) => {
        const status = statusFromReason(d.reason);
        return { materialId: d.id, title: d.title ?? '(untitled)', ...locate(d.id), url: d.url ?? null, status, detail: PLAIN_ENGLISH[status] };
    });

    onProgress?.({ phase: 'done', checked: total, total });

    return {
        totalVideos: total,
        okCount: total - brokenItems.length,
        brokenItems,
        embeddingNote: EMBEDDING_NOTE,
    };
};
