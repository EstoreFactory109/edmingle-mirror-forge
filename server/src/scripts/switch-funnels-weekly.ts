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
import { SEED_OFFER_COPY, SEED_WEEKLY_PRICE_COPY, SEED_WEEKLY_PRICE_FAQ, isSameAmountWeekly } from '@/services/Funnel/funnelSeed';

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

        // Price wording: "₹99 for your first week" reads as a one-off trial when
        // ₹99 is really charged every week. Only a line that still holds the
        // standard seed text (or is already the new text) is replaced; anything
        // a person has edited by hand is left alone and reported.
        const notes: string[] = [];
        if (isSameAmountWeekly('weekly', offer.first_period_amount, amountPaise)) {
            const w = SEED_WEEKLY_PRICE_COPY;
            const swap = (key: string, current: unknown, oldText: string, newText: string) => {
                if (current === newText) return;
                if (current === oldText) set[key] = newText;
                else notes.push(`   LEFT ALONE (edited by hand): ${key} = "${String(current)}"`);
            };
            const o = SEED_OFFER_COPY;
            swap('offer.offer_label', offer.offer_label, o.offer_label, w.offer_label);
            swap('offer.first_period_label', offer.first_period_label, o.first_period_label, w.first_period_label);
            swap('offer.disclosure', offer.disclosure, o.disclosure, w.disclosure);
            swap('offer.cta_primary', offer.cta_primary, o.cta_primary, w.cta_primary);
            swap('offer.cta_sticky_title', offer.cta_sticky_title, o.cta_sticky_title, w.cta_sticky_title);
            swap('offer.cta_sticky_sub', offer.cta_sticky_sub, o.cta_sticky_sub, w.cta_sticky_sub);
            swap('offer.footnote', offer.footnote, o.footnote, w.footnote);
            swap('offer.pay_footnote', offer.pay_footnote, o.pay_footnote, w.pay_footnote);
            const rows = ((set['offer.order_rows'] as any[]) ?? offer.order_rows ?? []).map((r: any) => ({ ...r }));
            if (rows[0]) {
                if (rows[0].label === o.order_rows[0].label) rows[0].label = w.order_row_0_label;
                else if (rows[0].label !== w.order_row_0_label) notes.push(`   LEFT ALONE (edited by hand): order_rows[0].label = "${rows[0].label}"`);
            }
            if (rows[1]) {
                if (rows[1].label === o.order_rows[1].label && rows[1].sub === o.order_rows[1].sub) {
                    rows[1].label = w.order_row_1_label;
                    rows[1].sub = w.order_row_1_sub;
                } else if (rows[1].label !== w.order_row_1_label) notes.push(`   LEFT ALONE (edited by hand): order_rows[1] = "${rows[1].label}" / "${rows[1].sub}"`);
            }
            if (JSON.stringify(rows) !== JSON.stringify(offer.order_rows)) set['offer.order_rows'] = rows;
            const facts = ((set['offer.mandate_facts'] as string[]) ?? offer.mandate_facts ?? []).slice();
            if (facts[0] === o.mandate_facts[0]) facts[0] = w.mandate_fact_0;
            else if (facts[0] !== w.mandate_fact_0) notes.push(`   LEFT ALONE (edited by hand): mandate_facts[0] = "${facts[0]}"`);
            if (JSON.stringify(facts) !== JSON.stringify(offer.mandate_facts)) set['offer.mandate_facts'] = facts;
            const faq = ((set['content.faq'] as any[]) ?? content.faq ?? []).map((q: any) => ({ ...q }));
            if (!faq.some((q: any) => q.id === SEED_WEEKLY_PRICE_FAQ.id)) {
                faq.push({ ...SEED_WEEKLY_PRICE_FAQ });
                set['content.faq'] = faq;
            }
            const title = f.branding?.page_title;
            if (typeof title === 'string' && /for your first week/.test(title)) {
                set['branding.page_title'] = title.replace(/for your first week/, 'a week');
            }
        }

        console.log(`== ${f.slug} (${f.status})`);
        notes.forEach((n) => console.log(n));
        console.log(`   price: ₹${(offer.recurring_amount ?? 0) / 100}/${offer.recurring_interval ?? 'monthly'} -> ₹${amountPaise / 100}/week`);
        console.log(`   mandate max: ₹${(offer.mandate_max_amount ?? 0) / 100} -> ₹${amountPaise / 100}`);
        for (const [key, value] of Object.entries(set)) {
            if (key.startsWith('offer.recurring') || key === 'offer.mandate_max_amount') continue;
            console.log(`   copy: ${key} updated`);
            if (typeof value === 'string') console.log(`         "${value}"`);
            else if (key === 'offer.order_rows' || key === 'offer.mandate_facts') console.log(`         ${JSON.stringify(value)}`);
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
