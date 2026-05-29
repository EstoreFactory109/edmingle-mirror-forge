/**
 * Verify detectRecordingScope routes type-specific questions to the right flow.
 * Run: pnpm tsx server/src/scripts/test-recording-scope.ts
 */

function detectRecordingScope(text: string): 'live' | 'video' | 'both' {
    const t = text.trim().toLowerCase();
    if (/\blive\s+(class|classes|session|sessions|lecture|lectures|recording|recordings|meeting|webinar|course|courses)/.test(t)) return 'live';
    if (/\brecording(s)?\s+(of|for)\s+(my\s+|the\s+|a\s+)?(class|classes|session|sessions|lecture|lectures|live)\b/.test(t)) return 'live';
    if (/\b(my|the)\s+(class|classes|session|sessions|lecture|lectures)\s+recording/.test(t)) return 'live';
    if (/\b(rewatch|re-watch)\s+(my\s+|the\s+|a\s+)?(class|classes|session|sessions|lecture|lectures)/.test(t)) return 'live';
    if (/\b(recorded\s+course|recorded\s+courses|video\s+course|video\s+courses|recorded\s+program|recorded\s+programme)/.test(t)) return 'video';
    if (/\bpre-?recorded\s+(course|courses|video|videos|material|materials|content)/.test(t)) return 'video';
    if (/\bcourse\s+(video|videos|material|materials|content|lesson|module|library)/.test(t)) return 'video';
    if (/\b(my|the)\s+(course|programme|program)\s+(videos|materials|content)/.test(t)) return 'video';
    return 'both';
}

const cases: Array<{ input: string; expected: 'live' | 'video' | 'both' }> = [
    // LIVE-specific
    { input: 'how to watch live class recordings', expected: 'live' },
    { input: 'where are my live class recordings', expected: 'live' },
    { input: 'recordings of my live session', expected: 'live' },
    { input: 'how to watch live lecture', expected: 'live' },
    { input: 'live recording', expected: 'live' },
    // Regressions from production
    { input: 'how to watch recorded videos for my live course', expected: 'live' },
    { input: 'how to watch recording of my classes', expected: 'live' },
    { input: 'recording of my class', expected: 'live' },
    { input: 'my class recording', expected: 'live' },
    { input: 'my session recordings', expected: 'live' },
    { input: 'rewatch my class', expected: 'live' },
    { input: 'how to rewatch my session', expected: 'live' },

    // VIDEO-specific
    { input: 'how to watch my recorded course videos', expected: 'video' },
    { input: 'how to access my video course', expected: 'video' },
    { input: 'where are the course videos', expected: 'video' },
    { input: 'how to watch course materials', expected: 'video' },
    { input: 'where is my course content', expected: 'video' },
    { input: 'recorded programme videos', expected: 'video' },
    { input: 'how to watch course lesson', expected: 'video' },
    { input: 'how to watch my course videos', expected: 'video' },
    { input: 'where are my course materials', expected: 'video' },
    { input: 'how to watch a pre-recorded course', expected: 'video' },

    // BOTH (generic, ambiguous)
    { input: 'how to watch recorded videos', expected: 'both' },
    { input: 'how to watch recordings', expected: 'both' },
    { input: 'where can I find my recordings', expected: 'both' },
    { input: 'how do I rewatch', expected: 'both' }
];

let pass = 0, fail = 0;
for (const c of cases) {
    const got = detectRecordingScope(c.input);
    const ok = got === c.expected;
    if (ok) pass++; else fail++;
    console.log(`${ok ? 'OK  ' : 'FAIL'}  expected=${c.expected.padEnd(5)}  got=${got.padEnd(5)}  "${c.input}"`);
}
console.log(`\n${pass} passed, ${fail} failed.`);
process.exit(fail === 0 ? 0 : 1);
