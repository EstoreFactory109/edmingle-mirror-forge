/**
 * Sanity-check isRenewalQuestion: catches renewal-how-to questions, skips status questions.
 * Run: pnpm tsx server/src/scripts/test-renewal-trigger.ts
 */

function isRenewalQuestion(text: string): boolean {
    const t = text.trim().toLowerCase();
    if (!t) return false;
    if (/\bhow\s+(do|to|can|should|may|might)\s+(i\s+|we\s+|you\s+)?(renew|extend|resubscrib|pay\b|subscrib)/.test(t)) return true;
    if (/\b(want\s+to|need\s+to|can\s+i|wish\s+to)\s+(renew|extend|resubscrib)\b/.test(t)) return true;
    if (/\brenewal\s+(process|steps|method|procedure|instructions|info|details|link)/.test(t)) return true;
    if (/\brenew\s+(my\s+)?(course|plan|subscription|membership|access|package)/.test(t)) return true;
    if (/\b(re)?subscribe\s+(again|to\s+continue)/.test(t)) return true;
    return false;
}

const cases: Array<{ input: string; expected: boolean }> = [
    // SHOULD trigger
    { input: 'How do I renew my course?', expected: true },
    { input: 'how to renew my plan', expected: true },
    { input: 'How can I renew?', expected: true },
    { input: 'I want to renew', expected: true },
    { input: 'i need to renew my course', expected: true },
    { input: 'renewal process', expected: true },
    { input: 'tell me the renewal procedure', expected: true },
    { input: 'renew my subscription', expected: true },
    { input: 'renew membership', expected: true },
    { input: 'how to extend my course', expected: true },
    { input: 'how to pay', expected: true },
    { input: 'how do I resubscribe', expected: true },
    { input: 'subscribe again', expected: true },
    { input: 'send me the renewal link', expected: true },

    // SHOULD NOT trigger (these go through normal AI)
    { input: 'when does my course expire?', expected: false },
    { input: 'is my course active', expected: false },
    { input: 'what is the renewal price', expected: false }, // pricing — different concern
    { input: 'when is my next class', expected: false },
    { input: 'show my classes', expected: false },
    { input: 'i paid yesterday but it didnt work', expected: false }, // payment issue, not how-to
    { input: 'hi pmate', expected: false } // covered by help trigger
];

let pass = 0, fail = 0;
for (const c of cases) {
    const got = isRenewalQuestion(c.input);
    const ok = got === c.expected;
    if (ok) pass++; else fail++;
    console.log(`${ok ? 'OK  ' : 'FAIL'}  expected=${c.expected}  got=${got}  "${c.input}"`);
}
console.log(`\n${pass} passed, ${fail} failed.`);
process.exit(fail === 0 ? 0 : 1);
