/**
 * The assistant's safety rules. Deterministic on purpose: a pregnant woman
 * asking about bleeding must reach a person every time, not most of the time,
 * so this runs BEFORE the model and does not depend on it.
 *
 * Errs towards handing over. A false alarm costs the team one message; a
 * missed one could cost far more.
 */

const MEDICAL_PATTERNS: RegExp[] = [
    // English
    /\bbleed(ing|s)?\b/i, /\bspotting\b/i, /\bblood\b/i, /\bpain(s)?\b/i, /\bpainful (contraction|cramp|stomach|belly|back)/i,
    /\bcramp(s|ing)?\b/i, /\bcontraction(s)?\b/i, /\bwater (broke|broken|leak)/i, /\bleak(ing|s)?\b/i, /\bdischarge\b/i,
    /\b(baby|bub)\b.{0,30}\b(not|no|less|stopped|isn'?t|hasn'?t)\b.{0,15}\b(mov|kick)/i, /\b(no|less|reduced|fewer)\b.{0,12}\b(movement|kicks?)\b/i,
    /\bfever\b/i, /\bdizz(y|iness)\b/i, /\bfaint(ed|ing)?\b/i, /\bvomit(ing|ed)?\b/i, /\bheadache\b/i, /\bblurr(ed|y)\b/i,
    /\bswell(ing|ed)?\b/i, /\bb\.?p\.?\b/i, /\bblood pressure\b/i, /\bsugar level/i, /\bmedicine(s)?\b/i, /\bmedication(s)?\b/i,
    /\btablet(s)?\b/i, /\bpill(s)?\b/i, /\bdose\b/i, /\bdosage\b/i, /\bsupplement(s)?\b/i, /\bis it safe\b/i, /\bsafe to\b/i,
    /\bemergency\b/i, /\bhospital\b/i, /\bmiscarriage\b/i, /\bunwell\b/i, /\bsick\b/i, /\binfection\b/i,
    // Hindi / Marathi typed in English letters
    /\bdard\b/i, /\bkhoon\b/i, /\bbukhar\b/i, /\bchakkar\b/i, /\bulti\b/i, /\bdawa(i|ee)?\b/i, /\bdavai\b/i, /\bgoli\b/i,
    /\bbaccha\b.{0,25}\b(hil|hal)/i, /\bsujan\b/i, /\btaap\b/i,
    // Devanagari: Hindi and Marathi
    /दर्द/, /खून/, /रक्त/, /बुखार/, /चक्कर/, /उल्टी/, /उलटी/, /दवा/, /दवाई/, /गोली/, /गोळी/, /सूजन/, /सूज/,
    /वेदना/, /ताप/, /औषध/, /दुखत/, /दुख रहा/, /रक्तस्राव/, /हिल नहीं/, /हालचाल/
];

/** Whether a message should go to a person instead of the assistant. */
export function isMedicalConcern(text: string | null | undefined): boolean {
    const clean = String(text ?? "");
    return MEDICAL_PATTERNS.some((pattern) => pattern.test(clean));
}

/** Sent, in all three languages, whenever a message is handed over as medical. */
export const MEDICAL_REPLY =
    "For anything about your health or your baby, please contact your doctor right away. In an emergency call 108.\n" +
    "हमारी टीम भी आपको जल्द मैसेज करेगी। / आमची टीमही तुम्हाला लवकरच मेसेज करेल.\n" +
    "Our team will also message you shortly.";

const URL_PATTERN = /https?:\/\/[^\s()[\]<>"']+/gi;

export function extractUrls(text: string | null | undefined): string[] {
    return (String(text ?? "").match(URL_PATTERN) ?? []).map((u) => u.replace(/[.,!?;:]+$/, ""));
}

/**
 * Markdown the model sometimes writes, turned into what WhatsApp shows:
 * [text](url) becomes the bare url, **bold** becomes WhatsApp's *bold*,
 * heading marks are dropped.
 */
export function toWhatsAppText(reply: string): string {
    return reply
        .replace(/\[([^\]]*)\]\((https?:\/\/[^\s)]+)\)/g, (_m, label: string, url: string) =>
            label.trim() && label.trim() !== url ? `${label.trim()}: ${url}` : url)
        .replace(/\*\*([^*]+)\*\*/g, "*$1*")
        .replace(/^#{1,6}\s+/gm, "")
        .trim();
}

const DOSAGE_PATTERN = /\b\d+(\.\d+)?\s?(mg|mcg|ml|iu|units?|tablets?|tabs?|capsules?|goli)\b/i;
const WRONG_CLASS_MODALITY_PATTERNS: RegExp[] = [
    /\bclasses?\s+(?:are\s+)?live\b/i,
    /\blive\s+classes?\b/i,
    /\blive\s+only\b/i,
    /\blive\s+on\s+video\b/i,
    /\b(?:there\s+are\s+)?no\s+recordings?\b/i
];

function misstatesClassModality(reply: string): boolean {
    if (WRONG_CLASS_MODALITY_PATTERNS.some((pattern) => pattern.test(reply))) return true;
    // "not live webinars" is the corrected claim; "live webinars" is not.
    return /\blive\s+webinars?\b/i.test(reply) && !/\bnot\s+live\s+webinars?\b/i.test(reply);
}

/**
 * Whether an answer may be sent: every link in it must be one a tool returned
 * this turn (the model must never invent or recall a link), and it must not
 * read like a dosage.
 */
export function isSafeReply(reply: string, allowedUrls: Iterable<string>): boolean {
    const allowed = new Set([...allowedUrls].map((u) => u.replace(/[.,!?;:]+$/, "")));
    if (extractUrls(reply).some((url) => !allowed.has(url))) return false;
    if (DOSAGE_PATTERN.test(reply)) return false;
    if (misstatesClassModality(reply)) return false;
    return true;
}
