/**
 * READ-ONLY diagnostic: explains why a trainer sees "No curriculum found" for a
 * given course. Walks the exact server logic: trainer access -> course.curriculums
 * -> curriculum display -> sections -> materials (display + schedule).
 *
 * Usage:
 *   cross-env DOTENV_CONFIG_PATH=server/.env tsx server/src/scripts/diag-trainer-curriculum.ts <courseId> <trainerUserId>
 */
import mongoose from "mongoose";
import { env } from "@/config/configurations";
import Course from "@/models/Courses/course.model";
import Profile from "@/models/Profile/profile.model";
import Curriculum from "@/models/Curriculum/curriculum.model";
import CurriculumSection from "@/models/Curriculum/curriculum_sections.model";
import CurriculumMaterial from "@/models/Curriculum/curriculum_materials.model";

async function main() {
    const courseId = process.argv[2];
    const trainerId = process.argv[3];
    if (!courseId || !trainerId) {
        console.error("Usage: tsx diag-trainer-curriculum.ts <courseId> <trainerUserId>");
        process.exit(1);
    }

    await mongoose.connect(`${env.mongoUri}/${env.mongoDbName}`);
    console.log(`Connected to ${env.mongoDbName}\n`);

    // 1) Trainer profile
    const trainer = await Profile.findById(trainerId).select("role first_name last_name email").lean();
    console.log("── TRAINER ─────────────────────────");
    if (!trainer) {
        console.log(`❌ No Profile with _id ${trainerId}`);
    } else {
        console.log(`name: ${(trainer as any).first_name} ${(trainer as any).last_name}`);
        console.log(`role: '${(trainer as any).role}'  ${(trainer as any).role === "trainer" ? "✅" : "❌ (must be exactly 'trainer')"}`);
    }

    // 2) Course + trainer assignment + published (the exact trainer-endpoint query)
    const rawCourse = await Course.findById(courseId).select("title is_published trainers curriculums").lean();
    console.log("\n── COURSE ──────────────────────────");
    if (!rawCourse) {
        console.log(`❌ No Course with _id ${courseId}`);
        await mongoose.disconnect();
        return;
    }
    const c: any = rawCourse;
    console.log(`title: ${c.title}`);
    console.log(`is_published: ${c.is_published}  ${c.is_published ? "✅" : "❌ trainer endpoint requires published"}`);
    const trainerAssigned = (c.trainers || []).map((t: any) => t.toString()).includes(trainerId);
    console.log(`trainers[] count: ${(c.trainers || []).length}`);
    console.log(`this trainer assigned: ${trainerAssigned ? "✅" : "❌ trainer endpoint requires trainers: trainerId"}`);
    console.log(`course.curriculums[] count: ${(c.curriculums || []).length}`);
    console.log(`course.curriculums ids: ${JSON.stringify((c.curriculums || []).map((x: any) => x.toString()))}`);

    if (!c.is_published || !trainerAssigned) {
        console.log("\n⛔ Trainer endpoint would 404 here ('Course not found / access denied') — but that shows 'Course not found', not 'No curriculum found'. So if you see the course, these are fine.");
    }

    // 3) Curriculums actually linked, with display
    console.log("\n── CURRICULUMS (by course_id) ──────");
    const curriculums = await Curriculum.find({ course_id: courseId }).select("name display sections_count course_id").lean();
    if (curriculums.length === 0) {
        console.log(`❌ No Curriculum docs have course_id == ${courseId}. This is the 'No curriculum found' cause: nothing is linked to the course.`);
    }
    for (const cur of curriculums as any[]) {
        const visibleToTrainer = cur.display === "all" || cur.display === "trainer";
        console.log(`• ${cur.name}  id=${cur._id}  display='${cur.display}' ${visibleToTrainer ? "✅" : "❌ hidden from trainer"}  sections_count=${cur.sections_count}`);
        const linked = (c.curriculums || []).map((x: any) => x.toString()).includes(cur._id.toString());
        console.log(`   linked in course.curriculums[]: ${linked ? "✅" : "❌ exists but NOT linked into course.curriculums"}`);

        // 4) Sections + display
        const sections = await CurriculumSection.find({ curriculum_id: cur._id })
            .select("name display automation automation_type automation_start_day").lean();
        console.log(`   sections: ${sections.length}`);
        for (const s of sections as any[]) {
            const secVisible = s.display === "all" || s.display === "trainer";
            console.log(`     - ${s.name}  display='${s.display}' ${secVisible ? "✅" : "❌ hidden from trainer"}  automation_type=${s.automation_type || "-"}`);

            // 5) Materials + display + schedule fields
            const mats = await CurriculumMaterial.find({ section_id: s._id })
                .select("title type display automate schedule_type schedule_date schedule_days").lean();
            for (const m of mats as any[]) {
                const matVisible = m.display === "all" || m.display === "trainer";
                console.log(`         · ${m.title}  display='${m.display}' ${matVisible ? "✅" : "❌"}  automate=${m.automate}  schedule_type=${m.schedule_type || "-"}  schedule_date=${m.schedule_date ? new Date(m.schedule_date).toISOString() : "-"}  schedule_days=${JSON.stringify(m.schedule_days || [])}`);
            }
        }
    }

    console.log("\n── VERDICT ─────────────────────────");
    const anyCurriculumVisible = (curriculums as any[]).some(cur =>
        (cur.display === "all" || cur.display === "trainer") &&
        (c.curriculums || []).map((x: any) => x.toString()).includes(cur._id.toString())
    );
    if (curriculums.length === 0) {
        console.log("➡ Course has NO curriculum docs at all → 'No curriculum found'. Create/attach a curriculum.");
    } else if ((c.curriculums || []).length === 0) {
        console.log("➡ Curriculum(s) exist but course.curriculums[] is empty → not linked. The fallback /curriculum-by-course should still find them by course_id; if it doesn't, the curriculum display is hiding them.");
    } else if (!anyCurriculumVisible) {
        console.log("➡ Curriculum(s) exist but none are visible to trainer (display student/none) → 'No curriculum found'. Set curriculum display to 'all'.");
    } else {
        console.log("➡ A trainer-visible curriculum IS linked. 'No curriculum found' should NOT happen from data. Suspect runtime: server not running, wrong API_BASE_URL, or auth/token. Check Network tab for /trainer/courses/{id}.");
    }

    await mongoose.disconnect();
}

main().catch(async (e) => {
    console.error(e);
    try { await mongoose.disconnect(); } catch {}
    process.exit(1);
});
