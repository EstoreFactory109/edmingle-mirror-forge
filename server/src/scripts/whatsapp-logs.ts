/**
 * READ-ONLY viewer for the WhatsApp audit log. Sends nothing, writes nothing.
 *
 * Usage:
 *   pnpm whatsapp:logs            # last 30 entries + today's summary
 *   pnpm whatsapp:logs -- 100     # last 100 entries
 */
import mongoose from 'mongoose';
import { env } from '@/config/configurations';
import WhatsappLog from '@/models/AuditLog/whatsappLog.model';

async function main() {
    const args = process.argv.slice(2).filter((a) => a !== '--');
    const limit = Math.max(1, Math.min(500, parseInt(args[0] || '30', 10) || 30));

    await mongoose.connect(`${env.mongoUri}/${env.mongoDbName}`);

    const total = await WhatsappLog.countDocuments({});
    const sent = await WhatsappLog.countDocuments({ success: true });
    const failed = await WhatsappLog.countDocuments({ success: false });

    console.log(`\nWhatsApp audit log — total: ${total}  |  ✅ sent: ${sent}  |  ❌ failed: ${failed}`);
    console.log(`(log is wiped every Sunday 11:59 AM IST)\n`);

    const rows = await WhatsappLog.find({}).sort({ createdAt: -1 }).limit(limit).lean();
    if (!rows.length) {
        console.log('No log entries yet. (The running server writes these; the test script exits too fast to flush.)');
        await mongoose.disconnect();
        process.exit(0);
    }

    console.log(`Last ${rows.length} entries (newest first):`);
    for (const r of rows) {
        const when = r.createdAt ? new Date(r.createdAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }) : '?';
        const mark = r.success ? '✅' : '❌';
        const tail = r.success ? `req:${r.requestId || 'n/a'}` : `err:${(r.error || '').slice(0, 80)}`;
        console.log(`  ${mark} ${when}  ${r.phone}  [${r.template || '-'}]  ${tail}`);
    }
    console.log('');

    await mongoose.disconnect();
    process.exit(0);
}

main().catch(async (e) => {
    console.error('Error reading WhatsApp logs:', e?.message || e);
    try { await mongoose.disconnect(); } catch {}
    process.exit(1);
});
