/**
 * Verify the 3 intent matchers route every realistic phrasing to the correct branch
 * and don't overlap. Run: pnpm tsx server/src/scripts/test-payment-triggers.ts
 */

function isRenewalQuestion(text: string): boolean {
    const t = text.trim().toLowerCase();
    if (!t) return false;
    if (/\brenew(al|ing|s|ed)?\b/.test(t)) return true;
    if (/\bresubscrib(e|ing|ed|tion)?\b/.test(t)) return true;
    if (/\bextend\s+(my\s+)?(course|plan|subscription|membership|access|package|enrollment)\b/.test(t)) return true;
    return false;
}

function isPurchaseQuestion(text: string): boolean {
    const t = text.trim().toLowerCase();
    if (!t) return false;
    if (/\bhow\s+(do|to|can|should|may|might)\s+(i\s+|we\s+|you\s+)?(purchase|buy|enroll|enrol|subscribe|join)\b/.test(t)) return true;
    if (/\b(want\s+to|need\s+to|wish\s+to)\s+(purchase|buy|enroll|enrol|subscribe|join)\b/.test(t)) return true;
    if (/\b(purchase|buy)\s+(a\s+|the\s+|new\s+)?(course|program|plan|package|subscription)\b/.test(t)) return true;
    if (/\benroll(ing)?\s+(in|to|into|for)\s+(a\s+|the\s+)?course\b/.test(t)) return true;
    return false;
}

function isGenericPaymentQuestion(text: string): boolean {
    const t = text.trim().toLowerCase();
    if (!t) return false;
    if (/\bhow\s+(do|to|can|should|may|might)\s+(i\s+|we\s+|you\s+)?pay\b/.test(t)) return true;
    if (/\bhow\s+to\s+make\s+(a\s+)?payment\b/.test(t)) return true;
    if (/\b(want\s+to|need\s+to|wish\s+to)\s+pay\b/.test(t)) return true;
    if (/\bpayment\s+(process|method|methods|options?|info|details|instructions)/.test(t)) return true;
    if (/\bhow\s+does\s+(payment|the\s+payment)\s+work\b/.test(t)) return true;
    if (/\bwhat('?s|\s+is)\s+the\s+payment\b/.test(t)) return true;
    return false;
}

type Bucket = 'renewal' | 'purchase' | 'generic' | 'none';
function route(t: string): Bucket {
    if (isRenewalQuestion(t)) return 'renewal';
    if (isPurchaseQuestion(t)) return 'purchase';
    if (isGenericPaymentQuestion(t)) return 'generic';
    return 'none';
}

const cases: Array<{ input: string; expected: Bucket }> = [
    // RENEWAL
    { input: 'How do I renew my course?', expected: 'renewal' },
    { input: 'how to renew', expected: 'renewal' },
    { input: 'renewal process', expected: 'renewal' },
    { input: 'I want to renew', expected: 'renewal' },
    { input: 'how do I resubscribe', expected: 'renewal' },
    { input: 'how do I pay to renew', expected: 'renewal' }, // mixed: renewal wins
    { input: 'extend my course', expected: 'renewal' },
    { input: 'renew my plan', expected: 'renewal' },

    // PURCHASE
    { input: 'How to purchase a course', expected: 'purchase' },
    { input: 'how do I buy a course', expected: 'purchase' },
    { input: 'how to enroll in a course', expected: 'purchase' },
    { input: 'I want to buy the prenatal program', expected: 'purchase' },
    { input: 'how do I join', expected: 'purchase' },
    { input: 'how to subscribe', expected: 'purchase' },

    // GENERIC PAYMENT
    { input: 'how to make a payment', expected: 'generic' },
    { input: 'How do I pay?', expected: 'generic' },
    { input: 'how to pay', expected: 'generic' },
    { input: 'payment process', expected: 'generic' },
    { input: 'payment methods', expected: 'generic' },
    { input: 'what is the payment process', expected: 'generic' },
    { input: 'how does payment work', expected: 'generic' },

    // NONE — should pass through to AI / normal flow
    { input: 'when is my next class', expected: 'none' },
    { input: 'show my recordings', expected: 'none' },
    { input: 'hi pmate', expected: 'none' }, // covered by isHelpRequest, not these
    { input: 'is my course active', expected: 'none' },
    { input: 'what is the price', expected: 'none' }
];

let pass = 0, fail = 0;
for (const c of cases) {
    const got = route(c.input);
    const ok = got === c.expected;
    if (ok) pass++; else fail++;
    console.log(`${ok ? 'OK  ' : 'FAIL'}  expected=${c.expected.padEnd(8)}  got=${got.padEnd(8)}  "${c.input}"`);
}
console.log(`\n${pass} passed, ${fail} failed.`);
process.exit(fail === 0 ? 0 : 1);
