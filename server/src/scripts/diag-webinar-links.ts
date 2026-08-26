/**
 * READ-ONLY diagnostic: does every webinar link in the DB sit under the base URL
 * configured on the MSG91 template its link mode uses?
 *
 * Covers BOTH sources of webinar links:
 *   1. Batch schedules (batch_schedules.webinar_link) — sent 30/15 min before class
 *      by BatchReminderAutomationService.
 *   2. Curriculum materials (curriculum_materials.webinar_link) on
 *      `webinar_schedules_for_students` sections — sent on each scheduled
 *      date/weekday by WebinarScheduleAutomationService.
 *
 * A WhatsApp URL button is <base>/{{1}}, so only the trailing segment of
 * `webinar_link` is sent, and the base is frozen when the template is approved.
 * That is why a schedule whose link is a page listing several webinars
 * (webinar_link_mode = 'multiple') uses a second template with its own base.
 *
 * Any link outside its mode's base falls back to the live-class template (link
 * inline in the body) — safe, but not the intended experience.
 * Run this after adding a webinar schedule, or after changing either template.
 *
 * Usage:  pnpm diag:webinar-links
 */
import 'dotenv/config';
import mongoose from 'mongoose';
import { env } from '@/config/configurations';
import BatchSchedule from '@/models/Courses/batch_schedules';
import CurriculumSection from '@/models/Curriculum/curriculum_sections.model';
import CurriculumMaterial from '@/models/Curriculum/curriculum_materials.model';
import '@/models/Courses/batches.model';
import '@/models/Courses/course.model';
import { webinarButtonSuffix, WebinarLinkMode } from '@/services/Whatsapp/sendWebinarReminder.service';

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

    console.log(`\nsingle   template: ${env.msg91WaWebinarTemplate || '(MSG91_WA_WEBINAR_TEMPLATE not set!)'}`);
    console.log(`         base:     ${env.msg91WaWebinarButtonBaseUrl}`);
    console.log(`multiple template: ${env.msg91WaWebinarMultiTemplate || '(MSG91_WA_WEBINAR_MULTI_TEMPLATE not set — these fall back)'}`);
    console.log(`         base:     ${env.msg91WaWebinarMultiButtonBaseUrl}`);
    console.log(`Schedules:   ${schedules.length} total, ${webinars.length} on webinar courses\n`);

    let ok = 0;
    let fallback = 0;
    let missing = 0;

    for (const s of webinars as any[]) {
        const mode: WebinarLinkMode = s.webinar_link_mode === 'multiple' ? 'multiple' : 'single';
        const where = `[${mode.padEnd(8)}] ${s.day_of_week} ${s.start_time}  "${s.batch_id?.course_id?.title}"`;
        const link = s.webinar_link;

        if (!link) {
            missing++;
            console.log(`  ⚠️  NO LINK    ${where}  — no reminder is sent at all`);
            continue;
        }

        const template = mode === 'multiple' ? env.msg91WaWebinarMultiTemplate : env.msg91WaWebinarTemplate;
        const suffix = template ? webinarButtonSuffix(link, mode) : null;

        if (suffix) {
            ok++;
            console.log(`  ✅ BUTTON     ${where}  → {{1}} = "${suffix}"`);
        } else {
            fallback++;
            console.log(`  ↩️  FALLBACK   ${where}  → ${link}`);
            console.log(
                template
                    ? `                 (not under the base — sends the live-class template instead)`
                    : `                 (no template configured for this mode — sends the live-class template instead)`
            );
        }
    }

    console.log(`\n  batch schedules — button: ${ok}   fallback-to-inline: ${fallback}   no link: ${missing}\n`);

    // ---- Curriculum webinar-schedule sections -------------------------------
    const webinarSections = await CurriculumSection.find({
        automation: true,
        automation_type: 'webinar_schedules_for_students',
    }).select('_id name').lean();

    const sectionNameById = new Map<string, string>(
        (webinarSections as any[]).map((s) => [s._id.toString(), s.name])
    );

    const materials = webinarSections.length > 0
        ? await CurriculumMaterial.find({ section_id: { $in: (webinarSections as any[]).map((s) => s._id) } }).lean()
        : [];

    console.log(`Curriculum webinar sections: ${webinarSections.length}, materials: ${materials.length}\n`);

    let mOk = 0;
    let mFallback = 0;
    let mMissing = 0;
    let mUnscheduled = 0;

    for (const m of materials as any[]) {
        const mode: WebinarLinkMode = m.webinar_link_mode === 'multiple' ? 'multiple' : 'single';
        const sectionName = sectionNameById.get(m.section_id?.toString()) || '(unknown section)';
        const when = m.webinar_schedule_type === 'day'
            ? (m.webinar_schedule_days || []).join(',') || '(no weekdays!)'
            : (m.webinar_schedule_date ? new Date(m.webinar_schedule_date).toISOString().slice(0, 10) : '(no date!)');
        const where = `[${mode.padEnd(8)}] ${when.padEnd(24)} "${sectionName}" / "${m.title}"`;
        const link = (m.webinar_link || '').trim();

        if (!link) {
            mMissing++;
            console.log(`  ⚠️  NO LINK    ${where}  — nothing is sent for this material`);
            continue;
        }

        const scheduled = m.webinar_schedule_type === 'day'
            ? Array.isArray(m.webinar_schedule_days) && m.webinar_schedule_days.length > 0
            : Boolean(m.webinar_schedule_date);
        if (!scheduled) {
            mUnscheduled++;
            console.log(`  ⚠️  NO SCHEDULE ${where}  — has a link but no send date/weekday, so it never sends`);
            continue;
        }

        const template = mode === 'multiple' ? env.msg91WaWebinarMultiTemplate : env.msg91WaWebinarTemplate;
        const suffix = template ? webinarButtonSuffix(link, mode) : null;

        if (suffix) {
            mOk++;
            console.log(`  ✅ BUTTON     ${where}  → {{1}} = "${suffix}"`);
        } else {
            mFallback++;
            console.log(`  ↩️  FALLBACK   ${where}  → ${link}`);
            console.log(
                template
                    ? `                 (not under the base — sends the live-class template instead)`
                    : `                 (no template configured for this mode — sends the live-class template instead)`
            );
        }
    }

    console.log(`\n  curriculum materials — button: ${mOk}   fallback-to-inline: ${mFallback}   no link: ${mMissing}   no schedule: ${mUnscheduled}\n`);
    await mongoose.disconnect();
}

main().catch(err => {
    console.error(err);
    process.exit(1);
});
