/**
 * Quick unit-style check for the isHelpRequest matcher.
 * Run: pnpm tsx server/src/scripts/test-help-trigger.ts
 */

// Re-implement here to test in isolation (the function is not exported).
function isHelpRequest(text: string): boolean {
    const t = text.trim().toLowerCase();
    if (!t) return false;
    if (/^(hi|hello|hey|hola|namaste|namaskar)[\s!.,?]*$/.test(t)) return true;
    if (/\bp\s*-?\s*mate\b/.test(t)) return true;
    if (/^(help|menu|start)[\s!.,?]*$/.test(t)) return true;
    if (/what (can|do) (you|u) (do|offer|help)/.test(t)) return true;
    return false;
}

const cases: Array<{ input: string; expected: boolean }> = [
    // Should trigger
    { input: 'hi pmate', expected: true },
    { input: 'Hi Pmate', expected: true },
    { input: 'Hi P-mate', expected: true },
    { input: 'hi p mate', expected: true },
    { input: 'hello pmate, what can you do?', expected: true },
    { input: 'hi', expected: true },
    { input: 'Hello!', expected: true },
    { input: 'hey.', expected: true },
    { input: 'help', expected: true },
    { input: 'MENU', expected: true },
    { input: 'start', expected: true },
    { input: 'what can you do', expected: true },
    { input: 'what do you offer', expected: true },
    { input: 'namaste', expected: true },

    // Should NOT trigger (real questions)
    { input: 'Hi, when is my next class?', expected: false },
    { input: 'Hello, can you send me the link?', expected: false },
    { input: 'When is my next class?', expected: false },
    { input: 'Show me yesterday\'s recording', expected: false },
    { input: 'Are my courses still active', expected: false },
    { input: 'help me find my recording', expected: false }, // "help me" is not "help" alone
    { input: 'hey, my payment failed', expected: false }
];

let pass = 0;
let fail = 0;
for (const c of cases) {
    const got = isHelpRequest(c.input);
    const ok = got === c.expected;
    if (ok) pass++; else fail++;
    console.log(`${ok ? 'OK  ' : 'FAIL'}  expected=${c.expected}  got=${got}  input="${c.input}"`);
}
console.log(`\n${pass} passed, ${fail} failed.`);
process.exit(fail === 0 ? 0 : 1);
