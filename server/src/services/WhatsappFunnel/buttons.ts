import type { WaInteractive } from "@/services/Msg91/sendMsg91Otp.service";

/**
 * Turns a funnel message into tap-to-answer WhatsApp buttons.
 *
 * Every prompt is written as plain text first — options as "*1.* label" lines
 * and "Reply *YES*" for the plan — so the same text is the fallback whenever
 * buttons cannot be sent. A tap comes back with the button id: the option's
 * number ("1", "2" …) or "yes", which the funnel already reads like a typed
 * answer.
 */

/** The line under a numbered list in text-only messages. */
export const REPLY_WITH_NUMBER = "👉 Just reply with the number";
/** "Reply *YES* …" in the plan and expired-link messages becomes a YES button. */
const REPLY_YES = "Reply *YES*";

const OPTION_LINE = /^\*(\d{1,2})\.\* (.+)$/;
const MAX_BODY = 1024;
const MAX_BUTTON_TITLE = 20;
const MAX_ROW_TITLE = 24;
const MAX_ROW_DESCRIPTION = 72;

const clip = (text: string, max: number) => (text.length <= max ? text : `${text.slice(0, max - 1).trimEnd()}…`);
const tidy = (text: string) => text.replace(/\n{3,}/g, "\n\n").trim();

export function toInteractive(text: string): WaInteractive | null {
    if (text.includes(REPLY_YES)) {
        const body = tidy(text.replace(REPLY_YES, "Tap *YES*"));
        return body.length <= MAX_BODY ? { type: "button", body, buttons: [{ id: "yes", title: "YES 👍" }] } : null;
    }

    const lines = text.split("\n");
    const options: { n: number; label: string }[] = [];
    const rest: string[] = [];
    for (const line of lines) {
        const m = line.trim().match(OPTION_LINE);
        if (m) options.push({ n: Number(m[1]), label: m[2].trim() });
        else if (line.trim() !== REPLY_WITH_NUMBER) rest.push(line);
    }
    // Only a single clean list numbered 1..n becomes buttons.
    if (options.length < 2 || options.length > 10 || options.some((o, i) => o.n !== i + 1)) return null;

    if (options.length <= 3 && options.every((o) => o.label.length <= MAX_BUTTON_TITLE)) {
        const body = tidy(`${rest.join("\n")}\n\n👇 Tap your answer`);
        if (body.length > MAX_BODY) return null;
        return { type: "button", body, buttons: options.map((o) => ({ id: String(o.n), title: o.label })) };
    }

    const rows = options.map((o) => ({
        id: String(o.n),
        title: clip(o.label, MAX_ROW_TITLE),
        ...(o.label.length > MAX_ROW_TITLE ? { description: clip(o.label, MAX_ROW_DESCRIPTION) } : {})
    }));
    // WhatsApp refuses a list with two rows of the same title.
    if (new Set(rows.map((r) => r.title)).size !== rows.length) return null;
    const body = tidy(`${rest.join("\n")}\n\n👇 Tap *Choose here* to pick your answer`);
    if (body.length > MAX_BODY) return null;
    return { type: "list", body, buttonText: "Choose here", rows };
}

/**
 * The id of a tapped button or list row in an inbound webhook, from
 * WhatsApp's shape ({ type, button_reply | list_reply: { id, title } }),
 * whether MSG91 sends it as an object or as a JSON string.
 */
export function tappedReplyId(interactive: unknown): string {
    let value: any = interactive;
    if (typeof value === "string") {
        try { value = JSON.parse(value); } catch { return ""; }
    }
    if (!value || typeof value !== "object") return "";
    const inner = value.interactive && typeof value.interactive === "object" ? value.interactive : value;
    const reply = inner.button_reply ?? inner.list_reply ?? inner.buttonReply ?? inner.listReply;
    const id = reply?.id ?? reply?.title;
    return typeof id === "string" || typeof id === "number" ? String(id).trim() : "";
}
