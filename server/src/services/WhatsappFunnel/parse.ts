/**
 * Reading a lead's WhatsApp replies in the funnel: an option number, a due
 * date, an address. Deterministic and side-effect free; when these cannot read
 * an answer the service asks the model (interpret.ts), then asks her again.
 */

const DAY_MS = 24 * 60 * 60 * 1000;
const IST_OFFSET_MS = 330 * 60 * 1000;

/** Devanagari digits typed on a Hindi/Marathi keyboard, as ASCII. */
export function normalizeDigits(text: string): string {
    return text.replace(/[०-९]/g, (d) => String("०१२३४५६७८९".indexOf(d)));
}

/** Lower case, punctuation to spaces, and "30pm" split to "30 pm" so times read the same however typed. */
const squash = (text: string) => normalizeDigits(text).toLowerCase()
    .replace(/[^a-z0-9ऀ-ॿ]+/g, " ")
    .replace(/(\d)([a-z])/g, "$1 $2")
    .trim();

export interface ChoiceOption {
    id: string;
    label: string;
}

/**
 * Which option she picked: by its number ("2", "2.", "option 2"), or by its
 * words ("first baby", "9:30 am"). Returns the index only when exactly one
 * option fits, so "7:30" against "7:30 AM" and "7:30 PM" is not guessed.
 */
export function matchOption(text: string, options: ChoiceOption[]): number | null {
    const clean = squash(text);
    if (!clean || options.length === 0) return null;

    const numbered = clean.match(/^(?:option |no |number )?(\d{1,2})(?: .*)?$/);
    if (numbered && !/^\d{1,2} ?(am|pm)\b/.test(clean) && !/^\d{1,2} \d{2}\b/.test(clean)) {
        const n = Number(numbered[1]);
        return n >= 1 && n <= options.length ? n - 1 : null;
    }

    const labels = options.map((o) => squash(o.label));
    const exact = labels.findIndex((l) => l === clean);
    if (exact >= 0) return exact;

    // Times typed loosely: "930", "9.30", "9:30am" all read as 9 30.
    const timeKey = (s: string) => {
        const m = s.match(/^(\d{1,2}) ?(\d{2})? ?(am|pm)?$/) ?? s.match(/^(\d{1,2})(\d{2}) ?(am|pm)?$/);
        return m ? `${Number(m[1])}:${m[2] ?? "00"}${m[3] ? ` ${m[3]}` : ""}` : null;
    };
    const asTime = timeKey(clean);
    if (asTime) {
        const hits = labels
            .map((l, i) => ({ i, key: timeKey(l) }))
            .filter(({ key }) => key && (key === asTime || (!asTime.includes(" ") && key.startsWith(`${asTime} `))));
        return hits.length === 1 ? hits[0].i : null;
    }

    const contained = labels
        .map((l, i) => ({ l, i }))
        .filter(({ l }) => l.length > 0 && (l.includes(clean) || (clean.length >= 4 && clean.includes(l))));
    return contained.length === 1 ? contained[0].i : null;
}

/** A first (and maybe last) name, or null if it does not look like one. */
export function parseName(text: string): string | null {
    const clean = text
        .replace(/^(hi|hello|hey|namaste)[,!. ]+/i, "")
        .replace(/^(my name is|my name's|i am|i'm|this is|mera naam|maza nav|माझं नाव|मेरा नाम)\s*/i, "")
        .replace(/\s+(hai|he|aahe|है|आहे)\.?$/i, "")
        .replace(/[.!,]+$/, "")
        .trim();
    if (clean.length < 2 || clean.length > 60) return null;
    if (/\d|https?:|@/.test(clean)) return null;
    if (!/^[\p{L}\p{M}][\p{L}\p{M}' .-]*$/u.test(clean)) return null;
    if (clean.split(/\s+/).length > 4) return null;
    return clean.replace(/\s+/g, " ");
}

/** Today's date in IST as UTC midnight, so date arithmetic is in whole days. */
function istToday(now: Date): Date {
    const ist = new Date(now.getTime() + IST_OFFSET_MS);
    return new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate()));
}

const iso = (d: Date) => d.toISOString().slice(0, 10);

/**
 * Week from a due date, exactly as the website's quiz works it out (and the
 * server's deriveFromWeek): 40 minus the weeks left, clamped to 4–42.
 */
export function weekForDueDate(dueIso: string, now: Date): number {
    const days = Math.round((new Date(`${dueIso}T00:00:00Z`).getTime() - istToday(now).getTime()) / DAY_MS);
    return Math.max(4, Math.min(42, Math.round(40 - days / 7)));
}

export interface DueDateAnswer {
    due_date: string;
    week: number;
}

/** The window a real due date can fall in: from 2 weeks ago to 300 days ahead. */
export function dueDateInRange(dueIso: string, now: Date): boolean {
    const due = new Date(`${dueIso}T00:00:00Z`);
    if (Number.isNaN(due.getTime()) || iso(due) !== dueIso) return false;
    const today = istToday(now).getTime();
    return due.getTime() >= today - 14 * DAY_MS && due.getTime() <= today + 300 * DAY_MS;
}

export function dueDateAnswer(dueIso: string, now: Date): DueDateAnswer | null {
    return dueDateInRange(dueIso, now) ? { due_date: dueIso, week: weekForDueDate(dueIso, now) } : null;
}

/** Due date for "N weeks pregnant", counted the way the quiz counts it. */
export function dueDateFromWeeks(weeks: number, now: Date): DueDateAnswer | null {
    if (!Number.isFinite(weeks) || weeks < 1 || weeks > 42) return null;
    const due = new Date(istToday(now).getTime() + Math.round((40 - weeks) * 7) * DAY_MS);
    return dueDateAnswer(iso(due), now);
}

const MONTHS: Record<string, number> = {
    jan: 1, january: 1, feb: 2, february: 2, mar: 3, march: 3, apr: 4, april: 4, may: 5, jun: 6, june: 6,
    jul: 7, july: 7, aug: 8, august: 8, sep: 9, sept: 9, september: 9, oct: 10, october: 10,
    nov: 11, november: 11, dec: 12, december: 12
};

function fromParts(day: number, month: number, year: number | null, now: Date): DueDateAnswer | null {
    if (!(month >= 1 && month <= 12 && day >= 1 && day <= 31)) return null;
    const pad = (n: number) => String(n).padStart(2, "0");
    if (year !== null) {
        const y = year < 100 ? 2000 + year : year;
        return dueDateAnswer(`${y}-${pad(month)}-${pad(day)}`, now);
    }
    // No year typed: the next date that can be a due date.
    const thisYear = istToday(now).getUTCFullYear();
    for (const y of [thisYear, thisYear + 1]) {
        const answer = dueDateAnswer(`${y}-${pad(month)}-${pad(day)}`, now);
        if (answer) return answer;
    }
    return null;
}

/**
 * A due date as she might type it — 14/03/2027, 14-3-27, 2027-03-14,
 * 14 March 2027, March 14, 14th Mar — or how far along she is: "22 weeks",
 * "5 months". Day-first, as written in India.
 */
export function parseDueDate(text: string, now: Date): DueDateAnswer | null {
    const clean = normalizeDigits(text).toLowerCase().trim();

    const weeks = clean.match(/\b(\d{1,2})\s*(?:weeks?|wks?|w|hafte|hafta|saptah|आठवडे|हफ्ते|सप्ताह)(?![a-z])/);
    if (weeks) return dueDateFromWeeks(Number(weeks[1]), now);
    const months = clean.match(/\b(\d{1,2})\s*(?:months?|mahine|mahina|mahinyacha|महीने|महिने|महिना)(?![a-z])/);
    if (months) {
        const m = Number(months[1]);
        return m >= 1 && m <= 9 ? dueDateFromWeeks(Math.round(m * 4.345), now) : null;
    }

    let m = clean.match(/\b(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})\b/);
    if (m) return fromParts(Number(m[3]), Number(m[2]), Number(m[1]), now);
    m = clean.match(/\b(\d{1,2})[-/.](\d{1,2})[-/.](\d{2}|\d{4})\b/);
    if (m) return fromParts(Number(m[1]), Number(m[2]), Number(m[3]), now);
    m = clean.match(/^(\d{1,2})[-/.](\d{1,2})$/);
    if (m) return fromParts(Number(m[1]), Number(m[2]), null, now);

    m = clean.match(/\b(\d{1,2})(?:st|nd|rd|th)?\s*(?:of\s+)?([a-z]{3,9})\.?,?\s*(\d{4})?\b/);
    if (m && MONTHS[m[2]]) return fromParts(Number(m[1]), MONTHS[m[2]], m[3] ? Number(m[3]) : null, now);
    m = clean.match(/\b([a-z]{3,9})\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s*(\d{4})?\b/);
    if (m && MONTHS[m[1]]) return fromParts(Number(m[2]), MONTHS[m[1]], m[3] ? Number(m[3]) : null, now);

    return null;
}

export interface AddressAnswer {
    address: string;
    city: string;
    pincode: string;
}

/**
 * A courier address in one message. The 6-digit pincode is required; the
 * part just before it (after the last comma) is taken as the city when she
 * wrote it that way.
 */
export function parseAddress(text: string): AddressAnswer | null {
    const clean = normalizeDigits(text).replace(/\s+/g, " ").trim();
    const pin = clean.match(/\b(\d{3})\s?(\d{3})\b(?!.*\b\d{3}\s?\d{3}\b)/);
    if (!pin) return null;
    const pincode = `${pin[1]}${pin[2]}`;
    if (!/^[1-9]/.test(pincode)) return null;
    const rest = (clean.slice(0, pin.index) + " " + clean.slice((pin.index ?? 0) + pin[0].length))
        .replace(/\b(pin ?code|pin|zip)\b[:\s-]*/gi, "")
        .replace(/\s*[,\-–]\s*$/g, "")
        .replace(/\s+,/g, ",")
        .replace(/\s+/g, " ")
        .trim()
        .replace(/[,.-]+$/, "")
        .trim();
    if (rest.replace(/[^\p{L}\p{N}]/gu, "").length < 10) return null;
    const parts = rest.split(",").map((p) => p.trim()).filter(Boolean);
    const city = parts.length >= 2 && parts[parts.length - 1].length <= 40 ? parts[parts.length - 1] : "";
    const address = city ? parts.slice(0, -1).join(", ") : rest;
    return { address: address.slice(0, 400), city, pincode };
}

// (?![a-z]) rather than \b: JavaScript's \b does not treat Devanagari as letters.
export const YES_PATTERN = /^(yes|y|yeah|yep|yup|ok|okay|sure|confirm|proceed|continue|pay|haan|han|haa|ha|ho|hoy|ji|हाँ|हां|हा|होय|हो|जी)(?![a-z\u0900-\u097f])/i;
export const RESTART_PATTERN = /^(restart|start again|start over|reset)\.?$/i;
export const SKIP_PATTERN = /^(skip|later|baad me|nantar)\.?$/i;

/** A plain greeting ("hi", "hello ji", "namaste") — when she comes back to the chat, not an answer. */
export const GREETING_PATTERN = /^(hi+|hey+|hello+|helo|hlo|hii+|namaste|namaskar|good (morning|afternoon|evening)|नमस्ते|नमस्कार|हाय|हैलो)( (there|ji|mam|ma'am|sir))?[\s!.🙏😊]*$/iu;
