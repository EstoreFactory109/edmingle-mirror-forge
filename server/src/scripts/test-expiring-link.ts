/**
 * Manual end-to-end test for the expiring webinar links.
 *
 * Mints a real link for the phone number you pass in, prints it, and optionally
 * sends it over WhatsApp through the same path a real webinar reminder takes.
 *
 * The expiry check is manual and deliberate: open the printed URL
 * LINK_MAX_CLICKS + 1 times and confirm the last one is refused. Note that
 * opening it in a browser counts, but curl does not — non-browser requests are
 * redirected without spending the budget (see linkRedirect.controller).
 *
 * Touches the database because reuse is part of the behaviour: run it twice with
 * the same phone and the second run must print the SAME token.
 *
 * Usage (from project root):
 *   pnpm test:link -- <phone> [webinarUrl] [--send]
 */
import 'dotenv/config';
import mongoose from 'mongoose';
import { env } from '@/config/configurations';
import { isLinkExpiryConfigured, mintForRecipients } from '@/services/WebinarLink/webinarLink.service';
import SendWebinarReminderService from '@/services/Whatsapp/sendWebinarReminder.service';

const DEFAULT_LINK = 'https://event.webinarjam.com/k50r1k/register/xwlq7psx';

async function main() {
    const args = process.argv.slice(2).filter((a) => a !== '--');
    const phone = args.find((a) => !a.startsWith('http') && !a.startsWith('--'));
    const webinarLink = args.find((a) => a.startsWith('http')) || DEFAULT_LINK;
    const alsoSend = args.includes('--send');

    if (!phone) {
        console.error('❌ Usage: pnpm test:link -- <phone> [webinarUrl] [--send]');
        process.exit(1);
    }

    console.log('\n  configuration');
    console.log('  -------------');
    console.log('  Enabled:      ', env.linkExpiryEnabled ? 'yes' : 'no  ❌ (set LINK_EXPIRY_ENABLED=true)');
    console.log('  Base URL:     ', env.linkBaseUrl || 'MISSING ❌ (set LINK_BASE_URL)');
    console.log('  Max clicks:   ', env.linkMaxClicks);
    console.log('  TTL hours:    ', env.linkTtlHours);
    console.log('  Expired page: ', env.linkExpiredUrl || '(built-in)');
    console.log('  Delivery:     ', env.linkDelivery);

    if (env.linkDelivery === 'button') {
        console.log('');
        console.log('  Button delivery — the webinar templates must ALREADY be re-approved with:');
        console.log(`    button URL = ${env.linkBaseUrl}/r/{{1}}`);
        console.log('  If they are still In Review, use LINK_DELIVERY=inline until they are Active.');
    }

    if (!isLinkExpiryConfigured()) {
        console.error('\n❌ Link expiry is not configured — nothing to test. See server/.env.example.\n');
        process.exit(1);
    }

    await mongoose.connect(env.mongoUri as string, { dbName: env.mongoDbName });

    console.log('\n  minting');
    console.log('  -------');
    console.log('  Phone:        ', phone);
    console.log('  Webinar link: ', webinarLink);

    const links = await mintForRecipients([phone], webinarLink);
    const link = links.get(phone);

    if (!link) {
        // The fail-open path: in production the student would silently receive
        // the original link instead. The reason is logged above.
        console.error('\n❌ No link was minted — a real send would fall back to the original link.\n');
        await mongoose.disconnect();
        process.exit(1);
    }

    console.log('\n  ✅ URL:        ', link.url);
    console.log('  Button {{1}}: ', link.token);
    console.log(`\n  Open it in a BROWSER ${env.linkMaxClicks + 1} times — number ${env.linkMaxClicks + 1} must be refused.`);
    console.log('  Re-run this command to confirm reuse returns the SAME token.');

    if (alsoSend) {
        console.log('\n  sending');
        console.log('  -------');
        const result = await SendWebinarReminderService.sendBulkReminders([phone], webinarLink, 'single');
        console.log(result.success ? '  ✅ Sent' : '  ❌ Failed', '—', result.message);
    } else {
        console.log('\n  (pass --send to also deliver it over WhatsApp)');
    }

    console.log('');
    await mongoose.disconnect();
}

main().catch((err) => {
    console.error(err);
    process.exit(1);
});
