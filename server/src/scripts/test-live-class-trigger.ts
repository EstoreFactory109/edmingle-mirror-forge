/**
 * Verify the live-class question matcher catches realistic phrasings without
 * stealing schedule-status questions ("when is my next class") from the AI.
 * Run: pnpm tsx server/src/scripts/test-live-class-trigger.ts
 */

function isLiveClassQuestion(text: string): boolean {
    const t = text.trim().toLowerCase();
    if (!t) return false;
    if (/\bhow\s+(do|to|can|should|may|might)\s+(i\s+|we\s+|you\s+)?(join|attend|enter)\s+(my\s+|the\s+|a\s+)?(live\s+)?(class|session|meeting|webinar)/.test(t)) return true;
    if (/\b(want\s+to|need\s+to|wish\s+to)\s+(join|attend)\s+(my\s+|the\s+|a\s+)?(live\s+)?(class|session|meeting|webinar)/.test(t)) return true;
    if (/\bhow\s+do\s+i\s+(get|find)\s+(the\s+)?(class|meeting|join)\s+link/.test(t)) return true;
    if (/\b(live\s+class|live\s+session)\s+(link|join|info|details)/.test(t)) return true;
    if (/\bwhere\s+(is|do\s+i\s+find)\s+(my\s+|the\s+)?(class|meeting|join)\s+(link|url)/.test(t)) return true;
    return false;
}

const cases: Array<{ input: string; expected: boolean }> = [
    // SHOULD trigger
    { input: 'How to join live class', expected: true },
    { input: 'how do I join my class', expected: true },
    { input: 'how to attend the class', expected: true },
    { input: 'how to enter the meeting', expected: true },
    { input: 'I want to join the class', expected: true },
    { input: 'I need to attend live session', expected: true },
    { input: 'how do I get the class link', expected: true },
    { input: 'how do I find the meeting link', expected: true },
    { input: 'where is my class link', expected: true },
    { input: 'live class link', expected: true },
    { input: 'live session join', expected: true },

    // SHOULD NOT trigger (go through AI for actual schedule/recording lookup)
    { input: 'when is my next class', expected: false },
    { input: 'what is my schedule', expected: false },
    { input: 'send me the recording', expected: false },
    { input: 'show my classes this week', expected: false },
    { input: 'is there a class today', expected: false },
    { input: 'hi pmate', expected: false },
    { input: 'how to renew', expected: false } // belongs to renewal handler
];

let pass = 0, fail = 0;
for (const c of cases) {
    const got = isLiveClassQuestion(c.input);
    const ok = got === c.expected;
    if (ok) pass++; else fail++;
    console.log(`${ok ? 'OK  ' : 'FAIL'}  expected=${c.expected}  got=${got}  "${c.input}"`);
}
console.log(`\n${pass} passed, ${fail} failed.`);
process.exit(fail === 0 ? 0 : 1);
