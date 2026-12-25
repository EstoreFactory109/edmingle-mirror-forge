/**
 * Preview the "today's video is live" WhatsApp reminder. Sends NOTHING.
 *
 *   pnpm diag:daily-video                 -> today
 *   pnpm diag:daily-video 2026-12-28      -> that IST day (checked at 7:00 AM IST)
 *   pnpm diag:daily-video 2026-12-28 7    -> the next 7 days from that date
 *
 * For each course with daily_video_reminder_enabled, prints which scheduled
 * videos appear that day and who would get the reminder (and who already has).
 */
import mongoose from 'mongoose';
import { env } from '@/config/configurations';
import { DailyVideoReminderAutomationService } from '@/services/BackgroundAutomation/dailyVideoReminderAutomation.service';

const mask = (phone: string) => phone.replace(/\d(?=\d{4})/g, '•');

async function main() {
    const [dateArg, daysArg] = process.argv.slice(2);
    const days = Math.max(1, Math.min(31, Number(daysArg) || 1));
    const startIst = dateArg || new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });

    await mongoose.connect(`${env.mongoUri}/${env.mongoDbName}`);
    console.log(`Template: ${env.msg91WaDailyVideoTemplate || '(MSG91_WA_DAILY_VIDEO_TEMPLATE not set - production would send nothing)'}`);

    const service = DailyVideoReminderAutomationService.getInstance();
    for (let i = 0; i < days; i++) {
        const now = new Date(new Date(`${startIst}T07:00:00+05:30`).getTime() + i * 86400000);
        const label = now.toLocaleDateString('en-GB', { timeZone: 'Asia/Kolkata', weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' });
        const report = await service.checkAndSend({ now, dryRun: true });
        if (report.length === 0) {
            console.log(`\n${label}: no reminder (no scheduled video today in any enabled course)`);
            continue;
        }
        for (const course of report) {
            const pending = course.recipients.filter((r) => !r.alreadySent).length;
            console.log(`\n${label}: "${course.course}" -> ${course.videos.join(', ')}`);
            console.log(`  ${course.recipients.length} student(s), ${pending} to send, ${course.recipients.length - pending} already sent`);
            for (const r of course.recipients) {
                console.log(`   - ${r.name} ${mask(r.phone)}${r.alreadySent ? ' (already sent)' : ''}`);
            }
        }
    }
    await mongoose.disconnect();
}

main().catch(async (error) => {
    console.error(error);
    try { await mongoose.disconnect(); } catch {}
    process.exit(1);
});
