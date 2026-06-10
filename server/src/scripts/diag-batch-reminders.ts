/**
 * READ-ONLY dry run for the 30/15-min batch reminder system. Sends NOTHING.
 *
 * Lists every active batch class scheduled for today (server/IST weekday),
 * how many minutes until it starts, how many active students would be
 * reminded, and whether it's currently inside the 30-min or 15-min window.
 *
 * Usage:
 *   pnpm diag:reminders
 */
import mongoose from 'mongoose';
import { env } from '@/config/configurations';
import BatchSchedule from '@/models/Courses/batch_schedules';
import Enrollment from '@/models/EnrollmentAndStudentManagement/enrollments.model';
import { isEnrollmentExpired } from '@/utils/enrollmentExpiration';
// Register models referenced via populate() so this standalone script can resolve them.
import '@/models/Courses/batches.model';
import '@/models/Courses/course.model';
import '@/models/Profile/profile.model';

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

function toDateOnly(d: any): Date {
    if (typeof d === 'string') {
        const [y, m, day] = d.split('-').map(Number);
        return new Date(y, m - 1, day);
    }
    const dt = new Date(d);
    dt.setHours(0, 0, 0, 0);
    return dt;
}
const toMin = (t: string) => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };

async function main() {
    await mongoose.connect(`${env.mongoUri}/${env.mongoDbName}`);

    const now = new Date();
    const dow = now.getDay();
    const curMin = now.getHours() * 60 + now.getMinutes();
    const todayDate = new Date(now.getFullYear(), now.getMonth(), now.getDate());

    console.log(`\nNow: ${now.toString()}`);
    console.log(`Weekday: ${dow} (${DAYS[dow]}), current minutes: ${curMin} (${now.getHours()}:${String(now.getMinutes()).padStart(2, '0')})\n`);

    const schedules = await BatchSchedule.find({ day_of_week: dow }).populate({
        path: 'batch_id',
        select: 'title course_id zoom_join_url start_date end_date students',
        populate: [
            { path: 'course_id', select: 'title' },
            { path: 'students', select: 'phone contact_number' }
        ]
    });

    if (!schedules.length) {
        console.log('No batch schedules on today\'s weekday.');
        await mongoose.disconnect();
        process.exit(0);
    }

    for (const s of schedules) {
        const batch = s.batch_id as any;
        if (!batch) continue;
        const start = toDateOnly(batch.start_date);
        const end = toDateOnly(batch.end_date);
        const active = todayDate >= start && todayDate <= end;
        const minutesUntil = toMin(s.start_time) - curMin;

        let windowLabel = '—';
        if (minutesUntil > 15 && minutesUntil <= 30) windowLabel = '⏰ 30-min window (would send NOW)';
        else if (minutesUntil > 0 && minutesUntil <= 15) windowLabel = '⏰ 15-min window (would send NOW)';
        else if (minutesUntil > 30) windowLabel = `upcoming (in ${minutesUntil} min)`;
        else windowLabel = 'past/started';

        // Count active students
        let activeCount = 0;
        const students: any[] = Array.isArray(batch.students) ? batch.students : [];
        const courseId = batch.course_id?._id ?? batch.course_id;
        if (active && courseId && students.length) {
            const enr = await Enrollment.find({ student_id: { $in: students.map((x: any) => x._id) }, course_id: courseId })
                .select('student_id expire_date status');
            const ok = new Set(enr.filter(e => !isEnrollmentExpired(e) && e.status !== 'inactive').map(e => e.student_id.toString()));
            activeCount = students.filter((x: any) => ok.has(x._id.toString()) && (x.phone || x.contact_number)).length;
        }

        console.log(`• ${batch.title} (${batch.course_id?.title || '?'}) ${s.start_time}-${s.end_time}`);
        console.log(`    active batch? ${active}   zoom link? ${!!batch.zoom_join_url}   active students w/ phone: ${activeCount}`);
        console.log(`    minutesUntil: ${minutesUntil}   → ${windowLabel}\n`);
    }

    await mongoose.disconnect();
    process.exit(0);
}

main().catch(async (e) => {
    console.error('Diagnostic error:', e?.message || e);
    try { await mongoose.disconnect(); } catch {}
    process.exit(1);
});
