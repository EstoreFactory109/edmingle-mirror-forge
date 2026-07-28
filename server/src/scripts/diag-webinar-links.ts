/**
 * READ-ONLY diagnostic: do the webinar schedules in the DB sit under the base URL
 * configured on the MSG91 webinar template's "Join Now" button?
 *
 * A WhatsApp URL button is <base>/{{1}}, so only the trailing segment of
 * `webinar_link` is sent. Any link outside the base falls back to the live-class
 * template (link inline in the body) — safe, but not the intended experience.
 * Run this after adding a webinar schedule, or after changing the template.
 *
 * Usage:  pnpm diag:webinar-links
 */
import 'dotenv/config';
import mongoose from 'mongoose';
import { env } from '@/config/configurations';
import BatchSchedule from '@/models/Courses/batch_schedules';
import '@/models/Courses/batches.model';
import '@/models/Courses/course.model';
import { webinarButtonSuffix } from '@/services/Whatsapp/sendWebinarReminder.service';

async function main() {
    await mongoose.connect(env.mongoUri as string, { dbName: env.mongoDbName });

    const schedules = await BatchSchedule.find({})
        .populate({
            path: 'batch_id',
            select: 'title course_id',
            populate: { path: 'course_id', select: 'title types' }
        })
        .lean();

    const webinars = schedules.filter((s: any) => s.batch_id?.course_id?.types === 'webinar');

    console.log(`\nTemplate:    ${env.msg91WaWebinarTemplate || '(MSG91_WA_WEBINAR_TEMPLATE not set!)'}`);
    console.log(`Button base: ${env.msg91WaWebinarButtonBaseUrl}`);
    console.log(`Schedules:   ${schedules.length} total, ${webinars.length} on webinar courses\n`);

    let ok = 0;
    let fallback = 0;
    let missing = 0;

    for (const s of webinars as any[]) {
        const where = `${s.day_of_week} ${s.start_time}  "${s.batch_id?.course_id?.title}"`;
        const link = s.webinar_link;

        if (!link) {
            missing++;
            console.log(`  ⚠️  NO LINK    ${where}  — no reminder is sent at all`);
            continue;
        }

        const suffix = webinarButtonSuffix(link);
        if (suffix) {
            ok++;
            console.log(`  ✅ BUTTON     ${where}  → {{1}} = "${suffix}"`);
        } else {
            fallback++;
            console.log(`  ↩️  FALLBACK   ${where}  → ${link}`);
            console.log(`                 (not under the base — sends the live-class template instead)`);
        }
    }

    console.log(`\n  button: ${ok}   fallback-to-inline: ${fallback}   no link: ${missing}\n`);
    await mongoose.disconnect();
}

main().catch(err => {
    console.error(err);
    process.exit(1);
});
