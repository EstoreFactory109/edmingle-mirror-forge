/**
 * Verify the recording-how-to matcher fires on general "how to watch" questions
 * but NOT on specific recording requests (those go through AI's resolveRecordingQuery).
 * Run: pnpm tsx server/src/scripts/test-recording-trigger.ts
 */

function isRecordingHowQuestion(text: string): boolean {
    const t = text.trim().toLowerCase();
    if (!t) return false;
    if (/\b(rewatch|re-watch)\b/.test(t)) return true;
    if (/\bhow\s+(do|to|can|should|may|might)\s+(i\s+|we\s+|you\s+)?(watch|access|view|see|find|get)\b/.test(t)) {
        if (/\b(recording|recordings|recorded|video|videos|missed\s+class|past\s+class|past\s+classes|past\s+session)/.test(t)) return true;
    }
    if (/\bwhere\s+(are|can\s+i\s+find|can\s+i\s+watch|do\s+i\s+find|to\s+watch)\s+(the\s+|my\s+|past\s+|recorded\s+)?(recording|recordings|video|videos)/.test(t)) return true;
    if (/\b(how|where)\s+can\s+i\s+(see|watch|access|find)\s+(the\s+|my\s+|past\s+)?(class|classes|session|sessions|video|videos|recording|recordings)/.test(t)) return true;
    return false;
}

const cases: Array<{ input: string; expected: boolean }> = [
    // SHOULD trigger
    { input: 'How to watch recorded videos', expected: true },
    { input: 'how to watch recordings', expected: true },
    { input: 'how to access recordings', expected: true },
    { input: 'how to watch missed class', expected: true },
    { input: 'how do I watch the videos', expected: true },
    { input: 'how do I view past classes', expected: true },
    { input: 'how to rewatch', expected: true },
    { input: 'where can I watch recordings', expected: true },
    { input: 'where are my recordings', expected: true },
    { input: 'where can I find my videos', expected: true },
    { input: 'how do i get my recording', expected: true },
    { input: 'how to see recorded class', expected: true },

    // SHOULD NOT trigger (these are SPECIFIC requests — go through AI)
    { input: "send me today's recording", expected: false },
    { input: "yesterday 9 PM recording", expected: false },
    { input: "today morning class", expected: false },
    { input: "i missed today's class", expected: false },

    // SHOULD NOT trigger (other intents)
    { input: 'when is my next class', expected: false },
    { input: 'how to join live class', expected: false },
    { input: 'how to renew', expected: false },
    { input: 'how to pay', expected: false },
    { input: 'hi pmate', expected: false }
];

let pass = 0, fail = 0;
for (const c of cases) {
    const got = isRecordingHowQuestion(c.input);
    const ok = got === c.expected;
    if (ok) pass++; else fail++;
    console.log(`${ok ? 'OK  ' : 'FAIL'}  expected=${c.expected}  got=${got}  "${c.input}"`);
}
console.log(`\n${pass} passed, ${fail} failed.`);
process.exit(fail === 0 ? 0 : 1);
