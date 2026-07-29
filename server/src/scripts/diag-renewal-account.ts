/**
 * READ-ONLY diagnostic: why did a given account get a renewal WhatsApp message?
 * Sends nothing, writes nothing.
 *
 * Usage:
 *   pnpm tsx src/scripts/diag-renewal-account.ts someone@example.com
 */
import mongoose from 'mongoose';
import { env } from '@/config/configurations';
import Profile from '@/models/Profile/profile.model';
import Enrollment from '@/models/EnrollmentAndStudentManagement/enrollments.model';
import Course from '@/models/Courses/course.model';
import WhatsappLog from '@/models/AuditLog/whatsappLog.model';

const ist = (d?: Date | null) =>
    d ? new Date(d).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }) : '—';

async function main() {
    const email = (process.argv.slice(2).filter((a) => a !== '--')[0] || '').trim().toLowerCase();
    if (!email) {
        console.error('Pass an email address.');
        process.exit(1);
    }

    await mongoose.connect(`${env.mongoUri}/${env.mongoDbName}`);
    console.log(`\nDB: ${env.mongoDbName}   |   now (IST): ${ist(new Date())}\n`);

    const profiles = await Profile.find({ email: new RegExp(`^${email}$`, 'i') }).lean();
    if (!profiles.length) {
        console.log(`No profile found for ${email}`);
        await mongoose.disconnect();
        process.exit(0);
    }

    for (const p of profiles as any[]) {
        console.log('─'.repeat(90));
        console.log(`PROFILE ${p._id}`);
        console.log(`  name: ${p.first_name || ''} ${p.last_name || ''}`);
        console.log(`  email: ${p.email}   phone: ${p.phone}   role: ${p.role}   verified: ${p.verified}`);
        console.log(`  created: ${ist(p.createdAt)}`);

        const enrollments = await Enrollment.find({ student_id: p._id })
            .sort({ createdAt: 1 })
            .lean();

        console.log(`\n  ENROLLMENTS (${enrollments.length}):`);
        for (const e of enrollments as any[]) {
            const course = e.course_id ? await Course.findById(e.course_id).select('title').lean() : null;
            const exp = e.expire_date ? new Date(e.expire_date) : null;
            const daysFromNow = exp
                ? Math.round((exp.getTime() - Date.now()) / 86400000)
                : null;
            console.log(`\n   • enrollment ${e._id}`);
            console.log(`     course       : ${(course as any)?.title || '?'} (${e.course_id})`);
            console.log(`     status       : ${e.status}   payment_status: ${e.payment_status}   is_trial: ${!!e.is_trial}`);
            console.log(`     expire_date  : ${exp ? exp.toISOString() : '—'}  | IST ${ist(exp)}  | ${daysFromNow === null ? '' : daysFromNow >= 0 ? `in ${daysFromNow} day(s)` : `${-daysFromNow} day(s) ago`}`);
            console.log(`     created      : ${ist(e.createdAt)}   updated: ${ist(e.updatedAt)}`);
            console.log(`     renewal_expired_reminders_sent: ${JSON.stringify(e.renewal_expired_reminders_sent || [])}`);
            console.log(`     trial_reminders_sent          : ${JSON.stringify(e.trial_reminders_sent || [])}`);
        }

        // WhatsApp audit log for every phone shape we can think of.
        const raw = (p.phone || '').toString().replace(/[\s\-()+]/g, '');
        const last10 = raw.slice(-10);
        const logs = await WhatsappLog.find({ phone: new RegExp(`${last10}$`) })
            .sort({ createdAt: -1 })
            .limit(60)
            .lean();

        console.log(`\n  WHATSAPP LOG for *${last10} (${logs.length} entr${logs.length === 1 ? 'y' : 'ies'}; log is wiped weekly):`);
        for (const l of logs as any[]) {
            console.log(`   ${l.success ? '✅' : '❌'} ${ist(l.createdAt)}  [${l.template || '-'}]  ${l.success ? `req:${l.requestId || 'n/a'}` : `err:${(l.error || '').slice(0, 100)}`}`);
        }
        console.log('');
    }

    await mongoose.disconnect();
    process.exit(0);
}

main().catch(async (e) => {
    console.error('diag error:', e?.message || e);
    try { await mongoose.disconnect(); } catch {}
    process.exit(1);
});
