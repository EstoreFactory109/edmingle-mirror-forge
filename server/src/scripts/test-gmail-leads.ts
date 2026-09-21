/**
 * Manual test / diagnostic for the inbound-email lead automation.
 *
 * Default is READ-ONLY. It reports the connection's health (especially how long
 * the push watch has left, which is how this feature dies quietly), what has
 * been processed recently, and — given a file — exactly what WOULD be sent for
 * a sample email, without sending it.
 *
 * Usage (from project root):
 *   pnpm diag:gmail-leads                      # connection health + recent leads
 *   pnpm diag:gmail-leads -- --file sample.txt # dry-run a sample email body
 *   pnpm diag:gmail-leads -- --renew           # renew the push watch now
 */
import 'dotenv/config';
import fs from 'fs';
import mongoose from 'mongoose';
import { env } from '@/config/configurations';
import GmailConnection from '@/models/Gmail/gmailConnection.model';
import GmailLead from '@/models/Gmail/gmailLead.model';
import { parseEmailLead, isSendable } from '@/services/Gmail/emailLead';
import { resolveFunnel } from '@/services/Gmail/funnelResolver';
import { loadFunnelCandidates, funnelUrlFor } from '@/services/Gmail/gmailLeadProcessor';
import { GmailWatchRenewalService } from '@/services/BackgroundAutomation/gmailWatchRenewal.service';
import { isAutomationEnabled } from '@/services/AutomationControl/automationControl.service';

const arg = (name: string): string | null => {
    const i = process.argv.indexOf(`--${name}`);
    return i >= 0 ? (process.argv[i + 1] ?? null) : null;
};

async function main() {
    await mongoose.connect(env.mongoUri as string, { dbName: env.mongoDbName });

    console.log('\n  configuration');
    console.log('  -------------');
    console.log('  automation enabled :', await isAutomationEnabled('gmail_inbound_leads'));
    console.log('  template           :', env.msg91WaInboundLeadTemplate || 'MISSING — nothing can send');
    console.log('  pubsub topic       :', env.gmailPubsubTopic || 'MISSING');
    console.log('  push service acct  :', env.gmailPushServiceAccount || 'MISSING — /push will refuse everything');
    console.log('  push audience      :', env.gmailPushAudience || 'MISSING — /push will refuse everything');
    console.log('  default funnel     :', env.gmailLeadDefaultFunnelSlug);
    console.log('  AI model / floor   :', `${env.gmailLeadAiModel} / ${env.gmailLeadAiMinConfidence}`,
        env.openaiApiKey ? '' : '(no OPENAI_API_KEY — AI step will always abstain)');

    const candidates = await loadFunnelCandidates();
    console.log('\n  published funnels it can choose between');
    console.log('  --------------------------------------');
    if (!candidates.length) console.log('  (none — nothing can be sent)');
    for (const c of candidates) console.log(`  ${c.slug.padEnd(30)} ${c.title}`);

    const connections: any[] = await GmailConnection.find({}).lean();
    console.log('\n  connected mailboxes');
    console.log('  -------------------');
    if (!connections.length) console.log('  (none — visit GET /api/gmail/oauth/start as an admin)');
    for (const c of connections) {
        const hrs = c.watch_expires_at
            ? Math.round((new Date(c.watch_expires_at).getTime() - Date.now()) / 3600000)
            : null;
        console.log(`  ${c.email}  active=${c.is_active}`);
        if (c.needs_reconnect) {
            console.log('    *** RECONNECT REQUIRED — Google rejected the refresh token. No leads are being');
            console.log('        processed. Visit GET /api/gmail/oauth/start and authorise again.');
            console.log('        If this recurs weekly, the OAuth app is still in "Testing" status.');
        }
        console.log(`    triggers on : ${(c.trigger_senders || []).join(', ') || 'NOTHING — set trigger_senders or no lead will ever fire'}`);
        console.log(`    watch       : ${hrs === null ? 'NOT WATCHING' : `${hrs}h left`}${hrs !== null && hrs < 24 ? '  <-- RENEW SOON' : ''}`);
        console.log(`    last push   : ${c.last_push_at ?? 'never'}`);
        if (c.last_error) console.log(`    last error  : ${c.last_error}`);
    }

    const recent: any[] = await GmailLead.find({}).sort({ createdAt: -1 }).limit(10).lean();
    console.log('\n  last 10 inbound emails');
    console.log('  ----------------------');
    if (!recent.length) console.log('  (none yet)');
    for (const r of recent) {
        console.log(`  ${String(r.status).padEnd(8)} ${r.lead_name ?? '-'} ${r.lead_phone ?? ''} -> ${r.funnel_slug ?? '-'} ${r.funnel_reason ? `[${r.funnel_reason}]` : ''}`);
        // The sender is the whole point of this listing when a lead was
        // skipped: it is how you learn what to actually put in
        // trigger_senders, rather than guessing and debugging silence.
        console.log(`           from: ${r.from_address ?? '(none parsed)'}  subject: ${r.subject ?? '-'}`);
        if (r.skip_reason) console.log(`           skipped: ${r.skip_reason}`);
        if (r.error) console.log(`           error: ${r.error}`);
    }

    const file = arg('file');
    if (file) {
        console.log(`\n  DRY RUN of ${file}`);
        console.log('  -----------------');
        const body = fs.readFileSync(file, 'utf8');
        const isHtml = /<[a-z][\s\S]*>/i.test(body);
        const lead = parseEmailLead(isHtml ? { html: body } : { text: body });

        console.log('  parsed name   :', lead.name ?? 'NONE');
        console.log('  parsed phone  :', lead.phone ?? 'NONE (unparseable or not an Indian mobile)');
        console.log('  parsed email  :', lead.email ?? 'NONE');
        console.log('  other fields  :', JSON.stringify(lead.fields));

        if (!isSendable(lead)) {
            console.log('\n  -> WOULD SKIP: not enough to send (needs both a name and a usable phone)');
        } else {
            const choice = await resolveFunnel(body, candidates);
            console.log(`\n  -> WOULD SEND to ${lead.phone}`);
            console.log(`     template  : ${env.msg91WaInboundLeadTemplate || 'MISSING'}`);
            console.log(`     body var  : ${lead.name}`);
            console.log(`     funnel    : ${choice?.slug ?? 'NONE'} [${choice?.reason ?? '-'}]${choice?.confidence ? ` conf=${choice.confidence}` : ''}`);
            console.log(`     link      : ${choice ? funnelUrlFor(choice.slug) : '-'}`);
        }
    }

    if (process.argv.includes('--renew')) {
        console.log('\n  renewing watches...');
        const n = await GmailWatchRenewalService.getInstance().renewDue();
        console.log(`  renewed ${n}`);
    }

    if (!file) console.log('\n  (read-only — pass --file <path> to dry-run a sample email)');
    await mongoose.disconnect();
}

main().catch(async (error) => {
    console.error(error);
    await mongoose.disconnect();
    process.exit(1);
});
