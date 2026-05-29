/**
 * Verify the recording-how-to matcher fires on general "how to watch" questions
 * but NOT on specific recording requests (those go through AI's resolveRecordingQuery).
 * Run: pnpm tsx server/src/scripts/test-recording-trigger.ts
 */

function hasSpecificRecordingHint(text: string): boolean {
    const t = text.toLowerCase();
    if (/\btoday\b|\byesterday\b/.test(t)) return true;
    if (/\b(morning|afternoon|evening|night)\b/.test(t)) return true;
    if (/\b\d{1,2}(:\d{2})?\s*(am|pm)\b/.test(t)) return true;
    return false;
}

function isRecordingHowQuestion(text: string): boolean {
    const t = text.trim().toLowerCase();
    if (!t) return false;
    if (hasSpecificRecordingHint(t)) return false;
    if (/\b(rewatch|re-watch)\b/.test(t)) return true;
    const isHowQuestion = /\bhow\s+(do|to|can|should|may|might|i|we|you)\b/.test(t) ||
                          /\bwhere\s+(can|do|are|is|to)\b/.test(t) ||
                          /\bhow\s+to\b/.test(t);
    if (!isHowQuestion) return false;
    if (/\b(recording|recordings|recorded|video|videos|missed\s+class|past\s+class|past\s+classes|past\s+session)\b/.test(t)) return true;
    if (/\b(class|classes|session|sessions|lecture|lectures)\s+(recording|recordings|video|videos)\b/.test(t)) return true;
    if (/\b(course|programme|program)\s+(video|videos|material|materials|content)\b/.test(t)) return true;
    return false;
}

const cases: Array<{ input: string; expected: boolean }> = [
    // SHOULD trigger — has clear "how to" prefix + recording context
    { input: 'How to what recording of my classes', expected: true },     // typo "what" — still has "how to" + "recording"
    { input: 'How to watch my recordings of my classes', expected: true },
    { input: 'How to watch videos of my recorded courses', expected: true },
    { input: 'How to watch the videos', expected: true },

    // Should NOT trigger — these are REQUESTS, not how-to questions → AI resolver handles them
    { input: 'Can you provide me the recording of my classes', expected: false },
    { input: 'Send me the recording of my class', expected: false },
    { input: 'Give me my class recording', expected: false },
    { input: 'I want the recording of my class', expected: false },
    { input: 'recording of my classes', expected: false },               // bare phrase — let AI ask "which one"
    { input: 'my class recording', expected: false },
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
