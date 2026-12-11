import { env } from "@/config/configurations";
import { callChatModel } from "@/services/Assistant/openaiChat";
import { isMedicalConcern, isSafeReply, toWhatsAppText } from "@/services/Assistant/safety";
import logger from "@/utils/logger";
import { perPeriod, periodAdjective, periodWord } from "@/services/Payments/billingInterval";

/**
 * Questions a lead asks in the middle of the WhatsApp funnel ("kitne din ki
 * class hai?", "can my husband join?", "what if I miss a class?"), answered
 * from the funnel's own facts — the same offer, FAQ and week the website
 * shows — and nothing else.
 *
 * Asked only after her message was not an answer to the step she is on, so a
 * normal answer never costs a model call. Medical messages never reach the
 * model; anything it cannot answer from the facts comes back as "unknown" and
 * the caller gives her the support number.
 */

export type LeadAnswer =
    | { kind: "answer"; reply: string }
    | { kind: "unknown" }          // a question the facts don't cover (or the answer failed a check)
    | { kind: "not_a_question" };  // a badly typed answer to the step: ask the step again as before

export interface LeadQuestionContext {
    /** What she was just asked, so the model can tell an answer attempt from a question. */
    stepPrompt: string;
    languageLabel?: string | null;
    batchLabel?: string | null;
    paymentLink?: string | null;
    introVideo?: string | null;
}

const TIMEOUT_MS = 12_000;
const MAX_REPLY = 700;
const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

const QUESTION_START = /^(what|whats|what's|how|when|where|why|which|who|can|could|is|are|do|does|will|should|kya|kitna|kitne|kitni|kab|kaise|kaha|kahan|kyu|kyun|kaun|konsa|kon|kay|kasa|kashi|kiti|kevha|kuthe)\b/i;
const QUESTION_WORDS = /(क्या|कितना|कितने|कितनी|कब|कैसे|कहाँ|कहां|क्यों|कौन|काय|किती|कधी|कसे|कशी|कुठे)/;

/** Whether a message reads like a question rather than an answer (used where a question could be mistaken for a name). */
export function looksLikeQuestion(text: string): boolean {
    const clean = String(text ?? "").trim();
    if (!clean) return false;
    if (/[?？]/.test(clean)) return true;
    return QUESTION_START.test(clean) || QUESTION_WORDS.test(clean);
}

const inr = (paise: unknown) => {
    const n = Number(paise);
    return Number.isFinite(n) ? `₹${(Math.round(n) / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 })}` : "";
};

function fill(template: unknown, vars: Record<string, string>): string {
    return String(template ?? "").replace(/\{\{\s*(\w+)\s*\}\}/g, (m, key) => vars[key] ?? m).trim();
}

/** Everything the model may answer from, as plain text. */
export function funnelFacts(funnel: any, ctx: LeadQuestionContext, now: Date = new Date()): string {
    const offer = funnel?.offer ?? {};
    const days = Number(offer.first_period_days ?? env.funnelFirstPeriodDays);
    const firstAmount = inr(offer.first_period_amount ?? env.funnelFirstPeriodAmountPaise);
    const recurring = inr(offer.recurring_amount);
    const start = new Date(now.getTime() + days * 864e5);
    const startDate = start.toLocaleDateString("en-IN", { day: "numeric", month: "long", timeZone: "Asia/Kolkata" });
    const vars = {
        first_period_days: String(days), first_amount: firstAmount, recurring_amount: recurring,
        mandate_max_amount: inr(offer.mandate_max_amount ?? offer.recurring_amount),
        // The web copy calls it {{mandate_max}}; both names must resolve.
        mandate_max: inr(offer.mandate_max_amount ?? offer.recurring_amount),
        start_date: startDate, first_debit_day: String(days + 1),
        period: periodWord(offer.recurring_interval),
        per_period: perPeriod(offer.recurring_interval),
        period_adj: periodAdjective(offer.recurring_interval)
    };
    const support = String(funnel?.branding?.support_phone || env.funnelSupportPhone);
    const content = funnel?.content ?? {};
    const lines: string[] = [];
    const add = (label: string, value: unknown) => {
        const text = String(value ?? "").trim();
        if (text) lines.push(`${label}: ${text}`);
    };

    add("Organisation", funnel?.branding?.org_name || "Pregnancy 101");
    add("Program", funnel?.whatsapp_label || funnel?.name);
    add("Teacher", [funnel?.trainer?.name, funnel?.trainer?.bio].filter(Boolean).join(". "));
    lines.push(
        `Price: ${firstAmount} for the first ${days} days of guided pre-recorded classes (${offer.first_period_refundable ? "refundable" : "not refundable"}).`,
        `Then ${recurring} per ${periodWord(offer.recurring_interval)}, from ${startDate}, paid automatically by UPI Autopay (limit ${vars.mandate_max_amount}).`
    );
    for (const item of offer.includes ?? []) add("Included", fill(item, vars));
    for (const fact of offer.mandate_facts ?? []) add("Autopay", fill(fact, vars));
    add("Terms", fill(offer.disclosure, vars));
    add("Payment", fill(offer.footnote, vars));
    add("Partner", fill(offer.partner_bonus_text, vars));

    const rows = ((content.week_one?.rows ?? []) as any[]).filter((r) => r?.session_title);
    if (rows.length) {
        lines.push("First week of classes:");
        for (const r of rows) lines.push(`- ${DAY_NAMES[r.day_of_week] ?? ""}: ${r.session_title}${r.mode === "recorded" ? " (recorded)" : ""}${r.note ? ` — ${r.note}` : ""}`);
        if (!rows.some((r) => r.day_of_week === 0)) lines.push("- Sunday: Partner Yoga");
    }
    add("If her doctor has restricted exercise", content.restriction_note);
    const bands = ((content.bands ?? []) as any[]).filter((b) => b?.focus);
    if (bands.length) {
        lines.push("What the classes focus on by week of pregnancy:");
        for (const b of bands) lines.push(`- Weeks ${b.from_week}–${b.to_week}: ${b.focus}`);
    }
    const languages = ((funnel?.language_options ?? []) as any[]).map((l) => l?.label).filter(Boolean);
    add("Class languages", languages.join(", "));
    const batchLabels = new Set<string>();
    for (const l of (funnel?.language_options ?? []) as any[]) for (const b of l?.batch_options ?? []) if (b?.label) batchLabels.add(b.label);
    for (const b of (content.batch_options ?? []) as any[]) if (b?.label) batchLabels.add(b.label);
    if (batchLabels.size && !content.batch_options_are_placeholder) {
        add("Class times (Indian time, same time every class day, chosen after joining)", [...batchLabels].join(", "));
    }
    add("Classes are on", "pre-recorded video; the class link comes on WhatsApp before every scheduled class");

    const faq = ((content.faq ?? []) as any[]).filter((q) => q?.question && q?.answer);
    if (faq.length) {
        lines.push("FAQ:");
        for (const q of faq) lines.push(`Q: ${fill(q.question, vars)}\nA: ${fill(q.answer, vars)}`);
    }

    lines.push("About her:");
    add("- Her class language", ctx.languageLabel);
    add("- Her class time", ctx.batchLabel);
    add("- Her payment link", ctx.paymentLink);
    add("- Introduction class video (in her language)", ctx.introVideo);
    add("- Rita ma'am's short video", funnel?.trainer?.video_url);
    add("Support phone / WhatsApp", support);

    return lines.join("\n").slice(0, 14_000);
}

function parseJson(content: string | null | undefined): any {
    const raw = String(content ?? "").trim().replace(/^```(?:json)?\s*|\s*```$/g, "");
    try {
        return JSON.parse(raw);
    } catch {
        const inner = raw.match(/\{[\s\S]*\}/);
        if (!inner) return null;
        try { return JSON.parse(inner[0]); } catch { return null; }
    }
}

const SYSTEM_PROMPT = [
    "You are the WhatsApp helper for a pregnancy class program. A mother is in the middle of signing up and was just asked a question by the bot.",
    "Read her message and decide:",
    '- If it is an attempt to answer the bot\'s question (a name, a date, a choice, an address, even badly typed), answer ONLY {"type":"not_a_question"}.',
    '- If it is a question or request you can answer fully from the FACTS, answer {"type":"answer","reply":"..."}.',
    '- Otherwise answer {"type":"unknown"}: the facts do not cover it, it is about health/symptoms/safety/medicine/diet, a complaint, a refund, a problem with a payment, she asks for a person, or it has nothing to do with the program (jokes, chit-chat, general knowledge).',
    "Rules for the reply:",
    "- Use ONLY the FACTS. Never add anything from your own knowledge (not even explaining what a class or practice is beyond what the FACTS say). Never guess, never invent prices, discounts, dates, links or promises.",
    "- Never give medical advice of any kind.",
    "- Reply in the language and script of HER MESSAGE (English, Hindi, Marathi or Hinglish), not her class language: an English question gets an English answer.",
    "- Warm, simple words. At most 3 short lines. WhatsApp text: *bold* allowed, no markdown links, no headings.",
    "- Do not repeat the bot's question; it is added after your reply.",
    "Answer only with the JSON object."
].join("\n");

/**
 * Her question answered from the funnel's facts, or why not. Never throws:
 * any error or a failed check is "unknown", which gets her the support number.
 */
export async function answerLeadQuestion(text: string, funnel: any, ctx: LeadQuestionContext, now: Date = new Date()): Promise<LeadAnswer> {
    const question = String(text ?? "").trim();
    if (!env.openaiApiKey || !question || isMedicalConcern(question)) return { kind: "unknown" };
    try {
        const message = await callChatModel([
            { role: "system", content: SYSTEM_PROMPT },
            {
                role: "user",
                content: `FACTS:\n${funnelFacts(funnel, ctx, now)}\n\nTHE BOT JUST ASKED HER:\n${ctx.stepPrompt.slice(0, 600)}\n\nHER MESSAGE:\n${question.slice(0, 500)}`
            }
        ], [], TIMEOUT_MS, env.whatsappFunnelQaModel);
        const parsed = parseJson(message.content);
        if (parsed?.type === "not_a_question") return { kind: "not_a_question" };
        if (parsed?.type !== "answer" || typeof parsed.reply !== "string") return { kind: "unknown" };

        const reply = toWhatsAppText(parsed.reply);
        const allowed = [ctx.paymentLink, ctx.introVideo, funnel?.trainer?.video_url].filter((u): u is string => Boolean(u));
        if (!reply || reply.length > MAX_REPLY || !isSafeReply(reply, allowed) || isMedicalConcern(reply)) {
            logger.warn(`WhatsApp funnel: answer refused by the checks (${reply.length} chars)`);
            return { kind: "unknown" };
        }
        return { kind: "answer", reply };
    } catch (error: any) {
        logger.warn(`WhatsApp funnel: model could not answer a question: ${error?.message ?? error}`);
        return { kind: "unknown" };
    }
}
