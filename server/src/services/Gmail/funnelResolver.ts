import axios from "axios";
import { env } from "@/config/configurations";
import logger from "@/utils/logger";

/**
 * Decides which funnel's link goes into the WhatsApp message.
 *
 * This chooses what a real person is sent, so it is built as a LOOKUP that can
 * fall back to a model, not as a model with a lookup bolted on:
 *
 *   1. Exact signal in the email — a slug, a course name, a program named
 *      outright. Deterministic, and it wins whenever it is present.
 *   2. Script detection — Devanagari in the body means the Marathi funnel,
 *      which is a fact about the text rather than an opinion about it.
 *   3. The model, and only to break a genuine tie between candidates.
 *   4. The configured default.
 *
 * The ordering matters because the funnels we actually have differ by
 * LANGUAGE, not by topic. A form submission that says "First Trimester" and
 * nothing else contains no signal at all about English versus Marathi — asked
 * to choose, a model would be guessing, and it would do so confidently. Steps
 * 1-2 are the cases where an answer is knowable; step 4 is the honest response
 * when it is not.
 */

export interface FunnelCandidate {
    slug: string;
    /** Course title, which is where the language actually shows up. */
    title: string;
}

export interface FunnelChoice {
    slug: string;
    reason: 'explicit_slug' | 'course_name' | 'script' | 'ai' | 'default' | 'only_one';
    /** Present only for 'ai'. */
    confidence?: number;
}

/** Devanagari — Marathi and Hindi both sit in this block. */
const DEVANAGARI = /[ऀ-ॿ]/;

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/**
 * The deterministic passes. Exported so the diagnostic can show which signal
 * fired without spending a model call.
 */
export function resolveFunnelDeterministic(
    content: string,
    candidates: FunnelCandidate[]
): FunnelChoice | null {
    if (candidates.length === 0) return null;
    if (candidates.length === 1) return { slug: candidates[0].slug, reason: 'only_one' };

    const haystack = norm(content);

    // 1. The slug itself, written out. Longest first so a slug that contains
    //    another one cannot be masked by it.
    const bySlugLength = [...candidates].sort((a, b) => b.slug.length - a.slug.length);
    for (const c of bySlugLength) {
        if (haystack.includes(norm(c.slug))) {
            return { slug: c.slug, reason: 'explicit_slug' };
        }
    }

    // 2. The course title, or a distinctive tail of it. "P101 Prenatal Onwards
    //    Care - Marathi" and "... - English" share everything but the last
    //    word, so the shared prefix is worthless and only the part that
    //    DIFFERS can identify a funnel.
    const distinctive = distinctiveTerms(candidates);
    for (const c of candidates) {
        const terms = distinctive.get(c.slug) ?? [];
        if (terms.some((t) => new RegExp(`\\b${t}\\b`).test(haystack))) {
            return { slug: c.slug, reason: 'course_name' };
        }
    }

    // 3. Written in Devanagari? Then it is the Marathi/Hindi funnel, if we have
    //    one. This is reading the text, not interpreting it.
    if (DEVANAGARI.test(content)) {
        const indic = candidates.find((c) => /marathi|hindi|devanagari/i.test(c.title));
        if (indic) return { slug: indic.slug, reason: 'script' };
    }

    return null;
}

/**
 * Whether the email mentions a course at all.
 *
 * The rule is: if no course is mentioned anywhere, the default funnel is sent.
 * This enforces that BEFORE the model is asked, rather than relying on the
 * model to notice and abstain — a model handed a list will produce a pick, and
 * it will attach a confident-looking number to it. The prompt asks it to
 * abstain; this makes abstaining the default when there is nothing to read.
 *
 * "Mentions a course" is deliberately generous: any word shared with a
 * candidate's title, any language name, or any non-Latin script. A pure form
 * submission — name, phone, email, pregnancy stage — contains none of those,
 * which is exactly the case this exists for.
 */
function mentionsACourse(content: string, candidates: FunnelCandidate[]): boolean {
    if (DEVANAGARI.test(content)) return true;

    const haystack = norm(content);
    const words = new Set(haystack.split(' ').filter(Boolean));

    // Any word from any candidate title, even one they share. A shared word
    // cannot IDENTIFY a funnel, but it does mean the email is talking about
    // the programme, which is when disambiguation is worth attempting.
    for (const c of candidates) {
        for (const w of norm(c.title).split(' ')) {
            if (w.length > 2 && words.has(w)) return true;
        }
        if (haystack.includes(norm(c.slug))) return true;
    }

    // Named languages, which are the axis these funnels actually differ on and
    // may be mentioned without naming the course.
    return /\b(english|marathi|hindi|marathi|language|bhasha)\b/.test(haystack);
}

/**
 * The words that appear in exactly one candidate's title.
 *
 * Shared words ("p101", "prenatal", "care") identify nothing when every funnel
 * carries them, and matching on one would pick whichever candidate happened to
 * be first.
 */
function distinctiveTerms(candidates: FunnelCandidate[]): Map<string, string[]> {
    const counts = new Map<string, number>();
    const perCandidate = new Map<string, string[]>();

    for (const c of candidates) {
        const words = [...new Set(norm(c.title).split(' ').filter((w) => w.length > 2))];
        perCandidate.set(c.slug, words);
        for (const w of words) counts.set(w, (counts.get(w) ?? 0) + 1);
    }

    const out = new Map<string, string[]>();
    for (const [slug, words] of perCandidate) {
        out.set(slug, words.filter((w) => counts.get(w) === 1));
    }
    return out;
}

/**
 * Asks the model to choose, and takes the answer only if it is confident AND
 * names a real candidate.
 *
 * A model asked to pick from a list will always pick. The confidence floor and
 * the membership check are what stop "it produced an answer" from being
 * mistaken for "there was an answer".
 */
async function resolveFunnelWithAi(
    content: string,
    candidates: FunnelCandidate[]
): Promise<FunnelChoice | null> {
    if (!env.openaiApiKey) return null;

    const system = [
        'You map an inbound enquiry to one marketing funnel.',
        'You are given the enquiry text and a list of candidate funnels with their course titles.',
        'The candidates often differ only by LANGUAGE (for example English vs Marathi).',
        'Choose a funnel ONLY if the enquiry contains real evidence for it — the language it is written in,',
        'a named programme, a named language, or an explicit slug.',
        'A pregnancy stage, a location, or a name is NOT evidence for one funnel over another.',
        'If there is no real evidence, return confidence 0 and slug null. Guessing is worse than abstaining.',
        'Reply as JSON: {"slug": string|null, "confidence": number between 0 and 1, "why": string}'
    ].join(' ');

    try {
        const response = await axios.post(
            'https://api.openai.com/v1/chat/completions',
            {
                model: env.gmailLeadAiModel,
                temperature: 0,
                messages: [
                    { role: 'system', content: system },
                    {
                        role: 'user',
                        content: JSON.stringify({
                            enquiry: content.slice(0, 4000),
                            candidates: candidates.map((c) => ({ slug: c.slug, course_title: c.title }))
                        })
                    }
                ],
                response_format: { type: 'json_object' }
            },
            {
                headers: { Authorization: `Bearer ${env.openaiApiKey}`, 'Content-Type': 'application/json' },
                timeout: 15000
            }
        );

        const raw = response.data?.choices?.[0]?.message?.content;
        if (!raw) return null;

        const parsed = JSON.parse(raw) as { slug?: string | null; confidence?: number; why?: string };
        const slug = parsed.slug ?? null;
        const confidence = Number(parsed.confidence ?? 0);

        // Must name a candidate we actually offered. A model inventing a
        // plausible-looking slug would otherwise produce a 404 link.
        if (!slug || !candidates.some((c) => c.slug === slug)) return null;
        if (!Number.isFinite(confidence) || confidence < env.gmailLeadAiMinConfidence) {
            logger.info(`Funnel AI abstained (confidence ${confidence}): ${parsed.why ?? 'no reason given'}`);
            return null;
        }

        return { slug, reason: 'ai', confidence };
    } catch (error: any) {
        // The model being down must not stop a lead being answered; the
        // default funnel is a perfectly good message.
        logger.error(`Funnel AI selection failed, falling back: ${error?.message ?? error}`);
        return null;
    }
}

/**
 * The full chain. Never returns a funnel that was not offered as a candidate.
 *
 * Returns null only when there are no candidates at all, which means nothing
 * can be sent.
 */
export async function resolveFunnel(
    content: string,
    candidates: FunnelCandidate[]
): Promise<FunnelChoice | null> {
    if (candidates.length === 0) return null;

    const deterministic = resolveFunnelDeterministic(content, candidates);
    if (deterministic) return deterministic;

    // No course mentioned anywhere -> the default, without asking the model.
    // See mentionsACourse: this is the ordinary case for a form submission,
    // and the model must not get the chance to guess its way out of it.
    if (mentionsACourse(content, candidates)) {
        const ai = await resolveFunnelWithAi(content, candidates);
        if (ai) return ai;
    }

    return { slug: defaultSlug(candidates), reason: 'default' };
}

/**
 * The funnel to send when nothing identifies one. English, in practice.
 *
 * Three layers, because the consequence of getting this wrong is every
 * unidentified lead being sent the WRONG-LANGUAGE course indefinitely, and it
 * would look like the feature working:
 *
 *   1. The configured slug, when it is actually published.
 *   2. Otherwise an English-titled funnel — if the configured slug is
 *      unpublished or renamed, falling through to "whichever is first" could
 *      silently route everyone to Marathi.
 *   3. Otherwise the first candidate, loudly, because the configuration is
 *      broken and someone needs to fix it.
 */
function defaultSlug(candidates: FunnelCandidate[]): string {
    const configured = candidates.find((c) => c.slug === env.gmailLeadDefaultFunnelSlug);
    if (configured) return configured.slug;

    const english = candidates.find((c) => /\benglish\b/i.test(c.title));
    if (english) {
        logger.warn(
            `Default funnel "${env.gmailLeadDefaultFunnelSlug}" is not published — ` +
            `using the English funnel "${english.slug}". Fix GMAIL_LEAD_DEFAULT_FUNNEL_SLUG.`
        );
        return english.slug;
    }

    logger.error(
        `Default funnel "${env.gmailLeadDefaultFunnelSlug}" is not published and no English funnel exists — ` +
        `falling back to "${candidates[0].slug}". Set GMAIL_LEAD_DEFAULT_FUNNEL_SLUG to a published slug.`
    );
    return candidates[0].slug;
}

export default resolveFunnel;
