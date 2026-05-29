/**
 * Verify looksLikeRecordingSpecifier catches typical follow-up replies to
 * "which recording?" without false-firing on schedule questions.
 * Run: pnpm tsx server/src/scripts/test-recording-specifier.ts
 */

function looksLikeRecordingSpecifier(text: string): boolean {
    const t = text.trim().toLowerCase();
    if (!t || t.length > 60) return false;
    if (/\brecording/.test(t)) return false;
    if (!/\b(today|yesterday)('?s){0,2}\b/.test(t)) return false;
    const hasTime = /\b\d{1,2}(:\d{2})?\s*(am|pm)\b/.test(t) ||
                    /\b(morning|afternoon|evening|night)\b/.test(t);
    if (!hasTime) return false;
    if (/^\s*(when|what|is|are|do|does|why|how|tell|show)\b/.test(t)) return false;
    return true;
}

const cases: Array<{ input: string; expected: boolean }> = [
    // SHOULD enrich — typical follow-ups to "which recording?"
    { input: "yesterday's 11:30 Am class", expected: true },
    { input: 'today morning class', expected: true },
    { input: 'yesterday 9 PM', expected: true },
    { input: 'today 10 AM class', expected: true },
    { input: 'yesterday evening class', expected: true },
    { input: 'today afternoon session', expected: true },
    { input: "yesterday's 10 am class", expected: true },
    // Possessive typos — regression from production
    { input: "Yesterdays's 11:30 AM class", expected: true },  // user typed extra 's
    { input: "Yesterdays 11:30 AM class", expected: true },    // missing apostrophe
    { input: "todays morning class", expected: true },         // missing apostrophe
    { input: "today's 9 PM", expected: true },

    // Should NOT enrich — already mentions "recording"
    { input: "yesterday's 9 PM recording", expected: false },
    { input: 'today morning class recording', expected: false },
    { input: "i want yesterday's recording", expected: false },

    // Should NOT enrich — schedule questions
    { input: 'When is my class today at 9 PM', expected: false },
    { input: 'Is there a class today', expected: false }, // no time
    { input: "What's my schedule today morning", expected: false },
    { input: 'Tell me my classes today', expected: false }, // no time
    { input: 'How to join today morning class', expected: false }, // starts with "how"

    // Should NOT enrich — no day or no time
    { input: 'morning class', expected: false }, // no day
    { input: 'yesterday', expected: false }, // no time
    { input: 'class at 11:30 am', expected: false }, // no day

    // Should NOT enrich — too long (likely a real question)
    { input: 'Can you please send me the class video from yesterday around 11:30 AM if possible', expected: false }
];

let pass = 0, fail = 0;
for (const c of cases) {
    const got = looksLikeRecordingSpecifier(c.input);
    const ok = got === c.expected;
    if (ok) pass++; else fail++;
    console.log(`${ok ? 'OK  ' : 'FAIL'}  expected=${c.expected}  got=${got}  "${c.input}"`);
}
console.log(`\n${pass} passed, ${fail} failed.`);
process.exit(fail === 0 ? 0 : 1);
