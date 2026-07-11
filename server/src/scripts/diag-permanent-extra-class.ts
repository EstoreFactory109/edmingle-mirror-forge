/**
 * Diagnose why a permanent (recurring) extra-class meeting link isn't showing.
 *
 * Walks every permanent TEMPLATE, and for a target date (default: today, IST host)
 * reports the full chain that must hold for a student to see a Join link:
 *   1. Does the recurrence rule fire on that date?  (MONTHLY_* only fires day 1-7)
 *   2. Was the concrete OCCURRENCE doc materialized?  (skipped if no free Zoom email)
 *   3. Is the target student in that occurrence's roster?
 *   4. Does the occurrence have emailForTheMeeting + zoom_meeting_id + zoom_join_url?
 *
 * Usage (from repo root):
 *   pnpm exec cross-env DOTENV_CONFIG_PATH=server/.env tsx server/src/scripts/diag-permanent-extra-class.ts
 *   ... diag-permanent-extra-class.ts --date 2026-07-11
 *   ... diag-permanent-extra-class.ts --student someone@example.com
 *   ... diag-permanent-extra-class.ts --student 665f... --date 2026-07-11
 */

import 'dotenv/config';
import mongoose from 'mongoose';
import { env } from '@/config/configurations';
import ExtraClass from '@/models/Courses/extraClass.model';
import Profile from '@/models/Profile/profile.model';
import { computeTimingsForDate, startOfDay, weekdayName } from '@/utils/extraClassRecurrence';

const arg = (flag: string): string | undefined => {
    const i = process.argv.indexOf(flag);
    return i >= 0 ? process.argv[i + 1] : undefined;
};

async function main() {
    await mongoose.connect(`${env.mongoUri}/${env.mongoDbName}`);

    const dateArg = arg('--date');
    const target = dateArg ? new Date(`${dateArg}T00:00:00`) : new Date();
    const day = startOfDay(target);
    const dayEnd = new Date(day.getFullYear(), day.getMonth(), day.getDate(), 23, 59, 59, 999);

    // Resolve the target student (by id or email), if provided.
    const studentArg = arg('--student');
    let studentId: string | null = null;
    if (studentArg) {
        const prof = mongoose.Types.ObjectId.isValid(studentArg)
            ? await Profile.findById(studentArg).select('_id first_name last_name email role').lean()
            : await Profile.findOne({ email: studentArg }).select('_id first_name last_name email role').lean();
        if (!prof) {
            console.log(`\n❌ No profile found for "${studentArg}"`);
        } else {
            studentId = String((prof as any)._id);
            console.log(`\n👤 Student: ${(prof as any).first_name} ${(prof as any).last_name} <${(prof as any).email}> role=${(prof as any).role} id=${studentId}`);
        }
    }

    console.log(`\n📅 Target date: ${day.toDateString()} (${weekdayName(day)})  [host TZ hours are IST if deployed via Docker]\n`);

    const templates = await ExtraClass.find({ class_type: 'permanent', parent_extra_class_id: null })
        .populate('trainer_id', 'first_name last_name')
        .lean();

    if (templates.length === 0) {
        console.log('No permanent templates found.');
        await mongoose.disconnect();
        return;
    }

    for (const t of templates as any[]) {
        console.log('─'.repeat(80));
        console.log(`TEMPLATE ${t._id}  mode=${t.student_selection_mode || 'manual'}  roster=${(t.student_id || []).length} student(s)`);
        console.log(`  recurrence: ${JSON.stringify(t.recurrence)}`);

        // 1. Does the rule fire today?
        const timings = t.recurrence ? computeTimingsForDate(t.recurrence, day) : [];
        if (timings.length === 0) {
            console.log(`  1) ❌ recurrence does NOT fire on ${weekdayName(day)} ${day.toDateString()}.`);
            console.log(`        (Reminder: MONTHLY_* rules only fire on the FIRST matching weekday of the month, i.e. day 1-7.)`);
            continue;
        }
        console.log(`  1) ✅ fires today with timings: ${timings.map(x => `${x.start_time}-${x.end_time}`).join(', ')}`);

        // 2-4. For each timing, inspect the concrete occurrence.
        for (const timing of timings) {
            const occ: any = await ExtraClass.findOne({
                parent_extra_class_id: t._id,
                date: { $gte: day, $lte: dayEnd },
                start_time: timing.start_time,
            }).lean();

            if (!occ) {
                console.log(`     • ${timing.start_time}-${timing.end_time}: ❌ occurrence NOT materialized`);
                console.log(`         → generator skipped it (most likely no free Zoom host email at that slot — only 3 exist, 1-hr buffer),`);
                console.log(`           or the template was created/edited after the daily 00:05 run and sync generation also failed. Check logs for`);
                console.log(`           "no free Zoom email for template ${t._id}".`);
                continue;
            }

            const inRoster = studentId ? (occ.student_id || []).map(String).includes(studentId) : null;
            console.log(`     • ${timing.start_time}-${timing.end_time}: ✅ occurrence ${occ._id}`);
            console.log(`         roster: ${(occ.student_id || []).length} student(s)${studentId ? `  | target in roster: ${inRoster ? '✅ yes' : '❌ NO'}` : ''}`);
            console.log(`         emailForTheMeeting: ${occ.emailForTheMeeting || '❌ MISSING (meeting can never be created)'}`);
            console.log(`         zoom_meeting_id:    ${occ.zoom_meeting_id || '— (not created yet; auto-creates ~30 min before start)'}`);
            console.log(`         zoom_join_url:      ${occ.zoom_join_url ? '✅ present' : '❌ empty (shows "Pending"; cleared nightly at 11 PM, recreated ~30 min before)'}`);

            if (!inRoster && studentId) {
                console.log(`         → Student not in this occurrence's roster. Occurrence rosters update only via enroll/batch-add event`);
                console.log(`           hooks or the weekly Sunday 00:30 reconcile — a student added AFTER materialization won't appear until then.`);
            }
        }
    }
    console.log('─'.repeat(80));

    await mongoose.disconnect();
}

main().catch(async (e) => {
    console.error(e);
    try { await mongoose.disconnect(); } catch {}
    process.exit(1);
});
