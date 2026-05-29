/**
 * Verify resolveRecordingDateRef handles every supported date phrasing and
 * correctly partitions today / yesterday / expired / future / none.
 * Run: pnpm tsx server/src/scripts/test-recording-date-ref.ts
 *
 * Assumes "today" is Friday 2026-05-29 IST when checking weekday cases.
 */

function parseDateReferenceFromText(text: string, todayOverride?: Date): Date | null {
    const t = text.trim().toLowerCase();
    const today = todayOverride
        ? new Date(Date.UTC(todayOverride.getUTCFullYear(), todayOverride.getUTCMonth(), todayOverride.getUTCDate()))
        : (() => {
            const now = new Date();
            const istOffset = 5.5 * 60 * 60 * 1000;
            const ist = new Date(now.getTime() + istOffset);
            return new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate()));
        })();
    const dayMs = 24 * 60 * 60 * 1000;

    if (/\bday\s+before\s+yesterday\b/.test(t)) return new Date(today.getTime() - 2 * dayMs);
    if (/\byesterday('?s){0,2}\b/.test(t)) return new Date(today.getTime() - dayMs);
    if (/\btoday('?s){0,2}\b/.test(t)) return today;

    const daysAgoMatch = t.match(/\b(\d{1,2})\s+days?\s+ago\b/);
    if (daysAgoMatch) {
        const n = parseInt(daysAgoMatch[1], 10);
        if (n >= 0 && n <= 31) return new Date(today.getTime() - n * dayMs);
    }

    const DAY_NAMES = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
    const weekdayMatch = t.match(/\b(monday|tuesday|wednesday|thursday|friday|saturday|sunday)('?s){0,2}\b/);
    if (weekdayMatch) {
        const userDow = DAY_NAMES.indexOf(weekdayMatch[1]);
        const todayDow = today.getUTCDay();
        let diff = todayDow - userDow;
        if (diff < 0) diff += 7;
        return new Date(today.getTime() - diff * dayMs);
    }

    const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
    const ABBR = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
    for (let i = 0; i < MONTHS.length; i++) {
        const pat1 = new RegExp(`\\b(${MONTHS[i]}|${ABBR[i]})\\s+(\\d{1,2})(?:st|nd|rd|th)?(?![:\\d])(?:[,\\s]+(\\d{4}))?\\b`);
        const pat2 = new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(${MONTHS[i]}|${ABBR[i]})(?:[,\\s]+(\\d{4}))?\\b`);
        const m2 = t.match(pat2);
        const m1 = !m2 ? t.match(pat1) : null;
        const m = m2 || m1;
        if (m) {
            const day = parseInt(m1 ? m[2] : m[1], 10);
            const yearStr = m[3];
            const year = yearStr ? parseInt(yearStr, 10) : today.getUTCFullYear();
            if (day >= 1 && day <= 31) {
                const d = new Date(Date.UTC(year, i, day));
                if (!isNaN(d.getTime())) return d;
            }
        }
    }

    const iso = t.match(/\b(\d{4})-(\d{1,2})-(\d{1,2})\b/);
    if (iso) {
        const d = new Date(Date.UTC(parseInt(iso[1]), parseInt(iso[2]) - 1, parseInt(iso[3])));
        if (!isNaN(d.getTime())) return d;
    }

    const slash = t.match(/\b(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})\b/);
    if (slash) {
        const day = parseInt(slash[1], 10);
        const month = parseInt(slash[2], 10) - 1;
        const year = parseInt(slash[3], 10);
        if (day >= 1 && day <= 31 && month >= 0 && month <= 11) {
            const d = new Date(Date.UTC(year, month, day));
            if (!isNaN(d.getTime())) return d;
        }
    }
    return null;
}

function resolveRecordingDateRef(text: string, todayOverride?: Date): 'today' | 'yesterday' | 'expired' | 'future' | 'none' {
    if (!text || text.trim().length === 0 || text.trim().length > 100) return 'none';
    if (/^\s*(when|what|is|are|do|does|why|how|tell|show)\b/i.test(text)) return 'none';
    if (/\brecording/i.test(text)) return 'none';
    const date = parseDateReferenceFromText(text, todayOverride);
    if (!date) return 'none';
    const today = todayOverride
        ? new Date(Date.UTC(todayOverride.getUTCFullYear(), todayOverride.getUTCMonth(), todayOverride.getUTCDate()))
        : (() => {
            const now = new Date();
            const istOffset = 5.5 * 60 * 60 * 1000;
            const ist = new Date(now.getTime() + istOffset);
            return new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate()));
        })();
    const dayMs = 24 * 60 * 60 * 1000;
    const diff = Math.round((date.getTime() - today.getTime()) / dayMs);
    if (diff === 0) return 'today';
    if (diff === -1) return 'yesterday';
    if (diff < -1) return 'expired';
    return 'future';
}

// "Today" for tests = Friday May 29 2026 (so weekday math is deterministic).
const TEST_TODAY = new Date(Date.UTC(2026, 4, 29)); // May 29 2026 = Friday

type Bucket = 'today' | 'yesterday' | 'expired' | 'future' | 'none';
const cases: Array<{ input: string; expected: Bucket }> = [
    // today
    { input: "today morning class", expected: 'today' },
    { input: "today's 9 PM class", expected: 'today' },
    { input: "todays 11:30 am", expected: 'today' },          // typo
    { input: "friday morning class", expected: 'today' },      // today IS Friday
    { input: "May 29 class", expected: 'today' },
    { input: "29 May 11:30 AM", expected: 'today' },
    { input: "2026-05-29 class", expected: 'today' },
    { input: "29/05/2026 11 AM", expected: 'today' },

    // yesterday
    { input: "yesterday 9 PM", expected: 'yesterday' },
    { input: "yesterday's 11:30 AM class", expected: 'yesterday' },
    { input: "yesterdays's 11:30 AM class", expected: 'yesterday' }, // typo
    { input: "thursday morning class", expected: 'yesterday' },      // yesterday WAS Thursday
    { input: "May 28 class", expected: 'yesterday' },
    { input: "28th May 11:30 AM", expected: 'yesterday' },
    { input: "2026-05-28", expected: 'yesterday' },
    { input: "1 day ago class", expected: 'yesterday' },

    // expired (older than yesterday)
    { input: "day before yesterday class", expected: 'expired' },
    { input: "Tuesday's 11:00 AM class", expected: 'expired' },     // Tuesday May 26 — 3 days ago
    { input: "Monday morning class", expected: 'expired' },          // Monday May 25
    { input: "Wednesday's class", expected: 'expired' },             // Wed May 27 — 2 days ago
    { input: "May 26 class", expected: 'expired' },
    { input: "3 days ago class", expected: 'expired' },
    { input: "2026-05-26", expected: 'expired' },

    // weekdays after today resolve to LAST occurrence (recording context) → expired
    { input: "Saturday morning class", expected: 'expired' },         // last Saturday = 6 days ago
    { input: "Sunday class", expected: 'expired' },                    // last Sunday = 5 days ago
    // future — only triggered by absolute dates after today
    { input: "May 30 class", expected: 'future' },
    { input: "2026-06-02", expected: 'future' },

    // none — must NOT capture
    { input: "When is my next class today", expected: 'none' },      // schedule q
    { input: "How to renew", expected: 'none' },
    { input: "yesterday's 9 PM recording", expected: 'none' },       // already says recording
    { input: "morning class", expected: 'none' },                     // no date ref
    { input: "Hi pmate", expected: 'none' }
];

let pass = 0, fail = 0;
for (const c of cases) {
    const got = resolveRecordingDateRef(c.input, TEST_TODAY);
    const ok = got === c.expected;
    if (ok) pass++; else fail++;
    console.log(`${ok ? 'OK  ' : 'FAIL'}  expected=${c.expected.padEnd(9)}  got=${got.padEnd(9)}  "${c.input}"`);
}
console.log(`\n${pass} passed, ${fail} failed.`);
process.exit(fail === 0 ? 0 : 1);
