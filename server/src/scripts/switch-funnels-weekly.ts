/**
 * Switch funnels to "₹99 every week" billing. DRY RUN unless --apply.
 *
 * For each target funnel it sets:
 *   offer.recurring_interval = 'weekly'
 *   offer.recurring_amount   = 9900   (₹99)
 *   offer.mandate_max_amount = 9900   (consent text: "up to ₹99 a week")
 *
 * and rewrites ONLY the "month" wording in its stored copy into the period
 * variables ({{period}}, {{per_period}}, {{period_adj}}) that the web page and
 * the WhatsApp AI now fill in. It deliberately does NOT call resync: resync
 * also rebuilds the hero, quiz, FAQ and more from the seed, which would throw
 * away hand-made quiz questions and edits.
 *
 * Only NEW purchases are affected. Every existing mandate keeps the plan it
 * was created with.
 *
 * Usage (from the repo root):
 *   DOTENV_CONFIG_PATH=server/.env npx tsx -r dotenv/config server/src/scripts/switch-funnels-weekly.ts
 *   DOTENV_CONFIG_PATH=server/.env npx tsx -r dotenv/config server/src/scripts/switch-funnels-weekly.ts --apply
 *   ... --slugs prenatal-onwards-program,preconception     (default: every published funnel)
 *   ... --amount 99                                         (rupees; default 99)
 */
import mongoose from 'mongoose';
import { env } from '@/config/configurations';
import Funnel from '@/models/Funnel/funnel.model';
import AdvertisementPage from '@/models/AdvertisementPage/advertisementPage.model';

const AD_OLD_PRICE = /₹99 for the first week/;
const AD_NEW_PRICE = '₹99 a week';

/** Exact phrases from the old seed, and what they become. Order matters. */
const REWRITES: [RegExp, string][] = [
    [/\{\{recurring_amount\}\}\/month/g, '{{recurring_amount}}{{per_period}}'],
    [/\{\{recurring_amount\}\} a month/g, '{{recurring_amount}} a {{period}}'],
    [/\{\{mandate_max\}\} a month/g, '{{mandate_max}} a {{period}}'],
    [/debited and then monthly/g, 'debited and then every {{period}}'],
    [/\{\{recurring_amount\}\} monthly plan/g, '{{recurring_amount}} {{period_adj}} plan'],
];

const rewrite = (text: unknown): string => {
    let out = String(text ?? '');
    for (const [re, to] of REWRITES) out = out.replace(re, to);
    return out;
};

const args = process.argv.slice(2).filter((a) => a !== '--');
const apply = args.includes('--apply');
const argValue = (name: string) => {
    const i = args.indexOf(name);
    return i >= 0 ? args[i + 1] : undefined;
};
const slugs = (argValue('--slugs') || '').split(',').map((s) => s.trim()).filter(Boolean);
const amountPaise = Math.round(Number(argValue('--amount') || 99) * 100);

async function main() {
    if (!Number.isInteger(amountPaise) || amountPaise < 100) {
        console.error('--amount must be a whole number of rupees, at least 1');
        process.exit(1);
    }
    await mongoose.connect(`${env.mongoUri}/${env.mongoDbName}`);

    const query = slugs.length ? { slug: { $in: slugs } } : { status: 'published' };
    const funnels: any[] = await Funnel.find(query).lean();
    console.log(`${apply ? 'APPLYING' : 'DRY RUN'}: ${funnels.length} funnel(s), ₹${amountPaise / 100} every week\n`);

    for (const f of funnels) {
        const offer = f.offer ?? {};
        const content = f.content ?? {};
        const set: Record<string, unknown> = {
            'offer.recurring_interval': 'weekly',
            'offer.recurring_amount': amountPaise,
            'offer.mandate_max_amount': amountPaise,
        };

        // Offer copy: plain strings.
        for (const field of ['disclosure', 'cta_sticky_sub', 'consent_text', 'footnote', 'pay_footnote', 'offer_label', 'cta_sticky_title', 'cta_primary']) {
            if (typeof offer[field] !== 'string') continue;
            const next = rewrite(offer[field]);
            if (next !== offer[field]) set[`offer.${field}`] = next;
        }
        if (Array.isArray(offer.order_rows)) {
            const rows = offer.order_rows.map((r: any) => ({ ...r, label: rewrite(r.label), sub: rewrite(r.sub) }));
            if (JSON.stringify(rows) !== JSON.stringify(offer.order_rows)) set['offer.order_rows'] = rows;
        }
        if (Array.isArray(offer.mandate_facts)) {
            const facts = offer.mandate_facts.map(rewrite);
            if (JSON.stringify(facts) !== JSON.stringify(offer.mandate_facts)) set['offer.mandate_facts'] = facts;
        }
        // Content that quotes the plan.
        if (Array.isArray(content.faq)) {
            const faq = content.faq.map((q: any) => ({ ...q, question: rewrite(q.question), answer: rewrite(q.answer) }));
            if (JSON.stringify(faq) !== JSON.stringify(content.faq)) set['content.faq'] = faq;
        }
        if (typeof content.book_caption === 'string') {
            const caption = rewrite(content.book_caption);
            if (caption !== content.book_caption) set['content.book_caption'] = caption;
        }

        console.log(`== ${f.slug} (${f.status})`);
        console.log(`   price: ₹${(offer.recurring_amount ?? 0) / 100}/${offer.recurring_interval ?? 'monthly'} -> ₹${amountPaise / 100}/week`);
        console.log(`   mandate max: ₹${(offer.mandate_max_amount ?? 0) / 100} -> ₹${amountPaise / 100}`);
        for (const [key, value] of Object.entries(set)) {
            if (key.startsWith('offer.recurring') || key === 'offer.mandate_max_amount') continue;
            console.log(`   copy: ${key} updated`);
            if (typeof value === 'string') console.log(`         "${value}"`);
        }

        // Anything still saying "month" was hand-edited or is new wording:
        // flag it for a human rather than guess.
        const after = JSON.stringify({ ...offer, ...Object.fromEntries(Object.entries(set).filter(([k]) => k.startsWith('offer.')).map(([k, v]) => [k.slice(6), v])), faq: set['content.faq'] ?? content.faq, book_caption: set['content.book_caption'] ?? content.book_caption });
        const leftovers = after.match(/[^"]{0,40}\bmonth(ly)?\b[^"]{0,40}/gi);
        if (leftovers?.length) {
            console.log(`   CHECK BY HAND, still mentions month:`);
            for (const l of leftovers) console.log(`     …${l}…`);
        }

        if (apply) {
            await Funnel.updateOne({ _id: f._id }, { $set: set });
            console.log('   ✔ updated');
        }
        console.log('');
    }

    // The ad landing pages' buttons quote the price too ("₹99 for the first
    // week →"). Same dry-run/apply rule; only that exact phrase is touched.
    const adPages: any[] = await AdvertisementPage.find({ status: 'published' }).lean();
    for (const page of adPages) {
        const blocks = (page.blocks ?? []).map((b: any) => ({
            ...b,
            meta: typeof b.meta === 'string' ? b.meta.replace(AD_OLD_PRICE, AD_NEW_PRICE) : b.meta
        }));
        const changed = blocks.filter((b: any, i: number) => b.meta !== page.blocks[i]?.meta);
        if (!changed.length) continue;
        console.log(`== ad page "${page.slug}": ${changed.length} button(s): "${page.blocks.find((b: any) => AD_OLD_PRICE.test(b.meta ?? ''))?.meta}" -> "${changed[0].meta}"`);
        if (apply) {
            await AdvertisementPage.updateOne({ _id: page._id }, { $set: { blocks } });
            console.log('   ✔ updated');
        }
    }

    if (!apply) console.log('\nNothing written. Re-run with --apply to update these funnels and ad pages.');
    await mongoose.disconnect();
}

main().catch((e) => { console.error(e); process.exit(1); });
