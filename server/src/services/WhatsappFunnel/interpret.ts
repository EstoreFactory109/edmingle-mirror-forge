import { env } from "@/config/configurations";
import { callChatModel } from "@/services/Assistant/openaiChat";
import logger from "@/utils/logger";
import { dueDateAnswer, dueDateFromWeeks, type ChoiceOption, type DueDateAnswer } from "./parse";

/**
 * The model as a fallback reader, for a reply the plain parsers could not
 * read: "pehla baccha hai", "मार्च के बीच में", "the evening one at half past
 * seven". It only ever picks from the options given or returns a date; its
 * answer is checked like any typed answer, and anything it cannot read is
 * null, which makes the service ask her again.
 */

const TIMEOUT_MS = 8_000;

function istToday(now: Date): string {
    return new Date(now.getTime() + 330 * 60_000).toISOString().slice(0, 10);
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

/** Index of the option her reply means, or null if it means none of them (or is unclear). */
export async function interpretChoice(question: string, options: ChoiceOption[], reply: string): Promise<number | null> {
    if (!env.openaiApiKey || !reply.trim()) return null;
    try {
        const list = options.map((o, i) => `${i + 1}. ${o.label}`).join("\n");
        const message = await callChatModel([
            {
                role: "system",
                content: "You read one reply to a multiple-choice question on WhatsApp. The reply may be in English, Hindi, Marathi or Hinglish. " +
                    'Answer only with JSON: {"option": <number>} for the option the reply clearly means, or {"option": null} if it is unclear, a question, or none of them. Never guess between two options.'
            },
            { role: "user", content: `Question: ${question}\nOptions:\n${list}\n\nReply: ${reply.slice(0, 300)}` }
        ], [], TIMEOUT_MS);
        const n = Number(parseJson(message.content)?.option);
        return Number.isInteger(n) && n >= 1 && n <= options.length ? n - 1 : null;
    } catch (error: any) {
        logger.warn(`WhatsApp funnel: model could not read a choice: ${error?.message ?? error}`);
        return null;
    }
}

/** Due date (or weeks pregnant) from a reply in any wording, checked against the same range as typed dates. */
export async function interpretDueDate(reply: string, now: Date): Promise<DueDateAnswer | null> {
    if (!env.openaiApiKey || !reply.trim()) return null;
    try {
        const message = await callChatModel([
            {
                role: "system",
                content: `Today is ${istToday(now)}. You read one WhatsApp reply to "When is your baby due?" in English, Hindi, Marathi or Hinglish. ` +
                    'Answer only with JSON: {"due_date": "YYYY-MM-DD"} if she gave a due date, {"weeks": <number>} if she said how many weeks pregnant she is ' +
                    '(convert months to weeks: months x 4.3), or {"unclear": true}. Dates are day-first. Never invent a date she did not give.'
            },
            { role: "user", content: reply.slice(0, 300) }
        ], [], TIMEOUT_MS);
        const parsed = parseJson(message.content);
        if (typeof parsed?.due_date === "string") return dueDateAnswer(parsed.due_date, now);
        if (parsed?.weeks !== undefined) return dueDateFromWeeks(Math.round(Number(parsed.weeks)), now);
        return null;
    } catch (error: any) {
        logger.warn(`WhatsApp funnel: model could not read a due date: ${error?.message ?? error}`);
        return null;
    }
}
