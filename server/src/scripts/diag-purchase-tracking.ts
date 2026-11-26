/**
 * READ-ONLY: are ₹99 funnel purchases reaching the ad platforms?
 *
 * For every funnel mandate whose ₹99 cleared in the window, reports:
 *   - browser   the page fired the Google Ads conversion / Meta pixel Purchase
 *               (browser_conversion_at, sent by reportDemoPurchase)
 *   - capi      the server's Meta Conversions API copy was accepted
 *               (conversion_demo_sent_at)
 *   - gclid/fbc/utm on her latest funnel lead, i.e. whether the platforms can
 *               attribute the sale to an ad click at all
 *
 * Prints counts and rates only; no names or phone numbers.
 *
 * Usage:
 *   pnpm tsx src/scripts/diag-purchase-tracking.ts          # last 14 days
 *   pnpm tsx src/scripts/diag-purchase-tracking.ts 30       # last 30 days
 */
import mongoose from 'mongoose';
import { env } from '@/config/configurations';
import RazorpaySubscription from '@/models/Payments/subscription.model';
import FunnelLead from '@/models/Funnel/funnelLead.model';

const pct = (n: number, d: number) => (d ? `${Math.round((n / d) * 100)}%` : '—');
const has = (v: unknown) => typeof v === 'string' && v.length > 0;

const browserFamily = (ua?: string | null): string => {
    if (!ua) return 'unknown';
    if (/Instagram/.test(ua)) return 'instagram-inapp';
    if (/FBAN|FBAV|FB_IAB/.test(ua)) return 'facebook-inapp';
    if (/WhatsApp/.test(ua)) return 'whatsapp-inapp';
    if (/iPhone|iPad/.test(ua)) return 'ios';
    if (/Android/.test(ua)) return 'android';
    return 'desktop/other';
};

async function main() {
    const days = Number(process.argv.slice(2).filter((a) => a !== '--')[0]) || 14;
    const since = new Date(Date.now() - days * 864e5);

    await mongoose.connect(`${env.mongoUri}/${env.mongoDbName}`);

    const subs: any[] = await RazorpaySubscription.find({
        funnel_id: { $ne: null },
        upfront_amount_paise: { $gt: 0 },
        authenticated_at: { $gte: since },
    }).select('student_id channel authenticated_at browser_conversion_at browser_conversion_source browser_conversion_tags conversion_demo_sent_at').lean();

    const rows = await Promise.all(subs.map(async (s) => {
        const lead: any = await FunnelLead.findOne({ profile_id: s.student_id })
            .sort({ createdAt: -1 }).select('gclid fbc fbp utm user_agent').lean();
        return { s, lead };
    }));

    const total = rows.length;
    const count = (f: (r: typeof rows[number]) => boolean) => rows.filter(f).length;

    const browser = count((r) => !!r.s.browser_conversion_at);
    const viaHandler = count((r) => r.s.browser_conversion_source === 'handler');
    const viaPoll = count((r) => r.s.browser_conversion_source === 'poll');
    const gtag = count((r) => r.s.browser_conversion_tags?.gtag === true);
    const fbq = count((r) => r.s.browser_conversion_tags?.fbq === true);
    const capi = count((r) => !!r.s.conversion_demo_sent_at);

    console.log(`₹99 funnel purchases, last ${days} days: ${total}`);
    console.log('');
    console.log(`Browser tags fired      ${browser}/${total} (${pct(browser, total)})   handler=${viaHandler} poll=${viaPoll}`);
    console.log(`  Google Ads gtag       ${gtag}/${total} (${pct(gtag, total)})`);
    console.log(`  Meta pixel            ${fbq}/${total} (${pct(fbq, total)})`);
    console.log(`Meta CAPI (server)      ${capi}/${total} (${pct(capi, total)})`);
    console.log('');
    console.log('Attribution on the buyer\'s latest lead:');
    console.log(`  gclid                 ${count((r) => has(r.lead?.gclid))}/${total}`);
    console.log(`  fbc                   ${count((r) => has(r.lead?.fbc))}/${total}`);
    console.log(`  fbp                   ${count((r) => has(r.lead?.fbp))}/${total}`);
    console.log(`  utm_source            ${count((r) => has(r.lead?.utm?.source))}/${total}`);
    console.log('');

    // Where the browser tag goes missing, by browser and channel.
    const groups = new Map<string, { n: number; fired: number }>();
    for (const r of rows) {
        const key = `${r.s.channel ?? 'unknown'} / ${browserFamily(r.lead?.user_agent)}`;
        const g = groups.get(key) ?? { n: 0, fired: 0 };
        g.n += 1;
        if (r.s.browser_conversion_at) g.fired += 1;
        groups.set(key, g);
    }
    console.log('Browser tag fired, by channel / browser:');
    for (const [key, g] of [...groups.entries()].sort((a, b) => b[1].n - a[1].n)) {
        console.log(`  ${key.padEnd(32)} ${g.fired}/${g.n} (${pct(g.fired, g.n)})`);
    }

    await mongoose.disconnect();
}
main().catch((e) => { console.error(e); process.exit(1); });
