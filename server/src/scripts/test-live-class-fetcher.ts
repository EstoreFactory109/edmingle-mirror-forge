/**
 * Live test of fetchUserCoursesWithType against the real DB.
 * Run: pnpm tsx server/src/scripts/test-live-class-fetcher.ts
 */
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import mongoose from 'mongoose';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, '../../.env'), override: true });

import aiRepository from '@/repository/ai/ai.repository';
import Enrollment from '@/models/EnrollmentAndStudentManagement/enrollments.model';
import '@/models/Courses/course.model';
import Curriculum from '@/models/Curriculum/curriculum.model';
import CurriculumSection from '@/models/Curriculum/curriculum_sections.model';

async function main() {
    await mongoose.connect(process.env.MONGODB_URI!, { dbName: process.env.DB_NAME });

    // Inspect for the dev phone (Ankan's verified test recipient)
    const lookup = await aiRepository.findStudentByAnyPhone('917047718419');
    if (!lookup.success || !lookup.data) {
        console.log('Student not found for that phone — cannot probe.');
        await mongoose.disconnect();
        return;
    }
    console.log(`Probing for student: ${lookup.data.first_name} (${lookup.data.studentId})`);

    const enrollments = await Enrollment.find({
        student_id: lookup.data.studentId,
        $or: [{ payment_status: 'paid' }, { payment_id: { $exists: true, $ne: null } }]
    }).populate('course_id', 'title types').lean();

    console.log(`Found ${enrollments.length} enrollment(s):`);
    for (const e of enrollments as any[]) {
        const c = e.course_id;
        console.log(`  - "${c?.title}"  type=${c?.types}  status=${e.status}  payment_status=${e.payment_status}  expire_date=${e.expire_date}`);

        if (c?.types === 'video') {
            const curricula = await Curriculum.find({ course_id: c._id }).select('_id name').lean();
            console.log(`    Curricula: ${curricula.length}`);
            for (const cu of curricula as any[]) {
                const sections = await CurriculumSection.find({
                    curriculum_id: cu._id,
                    automation: true
                }).select('name automation_type automation_period').lean();
                console.log(`      "${cu.name}" → ${sections.length} automation sections`);
                for (const s of sections as any[]) {
                    console.log(`        - "${s.name}": ${s.automation_type} (period: ${s.automation_period || 'n/a'})`);
                }
            }
        }
    }
    await mongoose.disconnect();
}
main().catch(e => { console.error(e); process.exit(1); });
