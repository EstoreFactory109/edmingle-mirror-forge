/**
 * Verify isDemoClassQuestion catches Thursday/demo phrasings and that the routing
 * order keeps these from being stolen by isLiveClassQuestion.
 * Run: pnpm tsx server/src/scripts/test-demo-class-trigger.ts
 */

function isDemoClassQuestion(text: string): boolean {
    const t = text.trim().toLowerCase();
    if (!t) return false;
    if (/\bdemo\s+(class|session|lecture|live|meeting)/.test(t)) return true;
    if (/\b(how|where)\s+(do\s+i|to|can\s+i)\s+(join|attend|enter|find|get)\s+(my\s+|the\s+|a\s+)?demo/.test(t)) return true;
    if (/\bthursday\b/.test(t) && /\b(class|session|live|demo|meeting|webinar|lecture)\b/.test(t)) return true;
    if (/\b(join|attend|enter)\s+(my\s+|the\s+|a\s+)?thursday\b/.test(t)) return true;
    return false;
}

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

// Mirror of handleSingleMessage routing order
function route(text: string): 'demo' | 'live' | 'none' {
    if (isDemoClassQuestion(text)) return 'demo';
    if (isLiveClassQuestion(text)) return 'live';
    return 'none';
}

const cases: Array<{ input: string; expected: 'demo' | 'live' | 'none' }> = [
    // DEMO — should land here, not on live
    { input: 'How to join thursday class', expected: 'demo' },
    { input: 'how do I join my thursday class', expected: 'demo' },
    { input: 'thursday demo class', expected: 'demo' },
    { input: 'how to join demo class', expected: 'demo' },
    { input: 'how to attend demo class', expected: 'demo' },
    { input: 'where is demo class link', expected: 'demo' },
    { input: 'how to enter the demo session', expected: 'demo' },
    { input: 'demo class details', expected: 'demo' },
    { input: 'join my thursday session', expected: 'demo' },
    { input: 'thursday class', expected: 'demo' },
    // Regression from production
    { input: 'how to join class on thursday', expected: 'demo' },
    { input: 'how to join class on thursday ?', expected: 'demo' },
    { input: 'is there a class on thursday', expected: 'demo' },
    { input: 'how can I attend the class on thursday', expected: 'demo' },
    { input: 'how do I join the class on thursday', expected: 'demo' },

    // LIVE — generic live class join
    { input: 'how to join live class', expected: 'live' },
    { input: 'how to attend the class', expected: 'live' },
    { input: 'live class link', expected: 'live' },

    // NONE
    { input: 'when is my next class', expected: 'none' },
    { input: 'how to renew', expected: 'none' },
    { input: 'hi pmate', expected: 'none' }
];

let pass = 0, fail = 0;
for (const c of cases) {
    const got = route(c.input);
    const ok = got === c.expected;
    if (ok) pass++; else fail++;
    console.log(`${ok ? 'OK  ' : 'FAIL'}  expected=${c.expected.padEnd(5)}  got=${got.padEnd(5)}  "${c.input}"`);
}
console.log(`\n${pass} passed, ${fail} failed.`);
process.exit(fail === 0 ? 0 : 1);
