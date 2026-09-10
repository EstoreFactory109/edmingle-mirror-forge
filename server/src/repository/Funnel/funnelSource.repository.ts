import Course from "@/models/Courses/course.model";
import Batch from "@/models/Courses/batches.model";
import Curriculum from "@/models/Curriculum/curriculum.model";
import CurriculumSection from "@/models/Curriculum/curriculum_sections.model";
import CurriculumMaterial from "@/models/Curriculum/curriculum_materials.model";
import logger from "@/utils/logger";
import serviceResponse from "@/utils/serviceResponse";

/**
 * The ONLY place that reads a course's batches for funnel generation.
 *
 * Every read below is an explicit `.select()`. That is not tidiness — the
 * existing public batch endpoints return whole documents, which carry
 * `students[]`, `zoom_start_url`, `zoom_meeting_password` and
 * `emailforTheMeeting`. A funnel is a public page, so the safe design is for
 * those fields never to enter the funnel pipeline at all: the generated document
 * has nowhere to put them, and this file is the single choke point where a bare
 * `.find()` could smuggle them in. Keep the projections, and never add a default
 * populate.
 */

export interface FunnelSourceData {
    course: any;
    batches: any[];
    materials: { _id: unknown; title: string }[];
    materialTitles: string[];
    trainer: { _id: unknown; first_name?: string; last_name?: string } | null;
}

class FunnelSourceRepository {
    /**
     * Loads everything the generator derives a funnel from, in one call.
     *
     * Missing curriculum or batches is NOT an error: the generator falls back to
     * seeded content and flags the funnel, because a course with no batches yet
     * is a perfectly normal thing to want a landing page for.
     */
    loadSource = async (courseId: string) => {
        const course = await Course.findById(courseId)
            .select("_id title description image_url intro_video_url price recurring_price_id trainers is_published hidden duration_hours")
            .populate({ path: "trainers", select: "_id first_name last_name" })
            .lean();

        if (!course) {
            logger.error(`Funnel source: course ${courseId} not found`);
            return new serviceResponse<null>(false, 404, "Course not found", null);
        }

        // Projected deliberately — see the file header. `schedule` is populated
        // with times only; a bare populate would pull webinar_link and
        // emailforTheMeeting along with it.
        const batches = await Batch.find({ course_id: courseId })
            .select("_id title start_date end_date schedule")
            .populate({ path: "schedule", select: "_id day_of_week start_time end_time" })
            .lean();

        // Curriculum -> sections -> materials, kept in authoring order so the
        // module strip reads the way the course was designed to be taught.
        const curriculums = await Curriculum.find({ course_id: courseId })
            .select("_id sections")
            .lean();

        const sectionIds = curriculums.flatMap((c: any) => c?.sections ?? []);
        const sections = sectionIds.length
            ? await CurriculumSection.find({ _id: { $in: sectionIds } })
                .select("_id name section_order materials display")
                .sort({ section_order: 1 })
                .lean()
            : [];

        const visibleSections = sections.filter((s: any) => s?.display !== 'none');
        const materialIds = visibleSections.flatMap((s: any) => s?.materials ?? []);

        const materialDocs = materialIds.length
            ? await CurriculumMaterial.find({ _id: { $in: materialIds } })
                .select("_id title material_order section_id display")
                .lean()
            : [];

        // Order by section, then by material order within the section. $in does
        // not preserve the order of the ids it was given, so the sort has to be
        // reapplied here rather than trusted from the query.
        const sectionRank = new Map<string, number>();
        visibleSections.forEach((s: any, i: number) => sectionRank.set(String(s._id), i));

        const materials = materialDocs
            .filter((m: any) => m?.display !== 'none' && (m?.title || '').trim())
            .sort((a: any, b: any) => {
                const sa = sectionRank.get(String(a.section_id)) ?? Number.MAX_SAFE_INTEGER;
                const sb = sectionRank.get(String(b.section_id)) ?? Number.MAX_SAFE_INTEGER;
                if (sa !== sb) return sa - sb;
                return (a.material_order ?? 0) - (b.material_order ?? 0);
            })
            .map((m: any) => ({ _id: m._id, title: String(m.title).trim() }));

        const trainers = (course as any)?.trainers;
        const trainer = Array.isArray(trainers) && trainers.length ? trainers[0] : null;

        return new serviceResponse<FunnelSourceData>(true, 200, "Funnel source loaded", {
            course,
            batches,
            materials,
            materialTitles: materials.map((m) => m.title),
            trainer
        });
    };
}

export default FunnelSourceRepository;
