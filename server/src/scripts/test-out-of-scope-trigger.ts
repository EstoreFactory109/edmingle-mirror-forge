/**
 * Verify isOutOfScopeQuestion catches small-talk + off-topic without stealing
 * any of the in-scope intents.
 * Run: pnpm tsx server/src/scripts/test-out-of-scope-trigger.ts
 */

function isOutOfScopeQuestion(text: string): boolean {
    const t = text.trim().toLowerCase();
    if (!t) return false;
    if (/\bhow\s+(are\s+you|r\s+u|you\s+doing|is\s+life|are\s+u)\b/.test(t)) return true;
    if (/\bwhat'?s\s+up\b|\bwhat\s+is\s+up\b|\bsup\b/.test(t)) return true;
    if (/\b(who|what)\s+are\s+you\b/.test(t)) return true;
    if (/\bwhere\s+are\s+you\s+from\b/.test(t)) return true;
    if (/\bwhat'?s?\s+your\s+(name|age)\b/.test(t)) return true;
    if (/\bare\s+you\s+(human|real|a\s+bot|an?\s+ai|a\s+person)\b/.test(t)) return true;
    if (/^(thanks?|thank\s+you|ty|thx|ok|okay|cool|nice|great|good|got\s+it|alright|fine|noted)[\s!.,?]*$/.test(t)) return true;
    if (/\b(you'?re|youre)\s+(great|awesome|nice|the\s+best|cool)\b/.test(t)) return true;
    if (/\btell\s+me\s+(a\s+)?(joke|story|riddle|poem)\b/.test(t)) return true;
    if (/\b(weather|news|stock|football|cricket|movie|song|recipe|gossip)\b/.test(t)) return true;
    if (/\b(your\s+favourite|your\s+favorite|favorite\s+(color|food|movie))\b/.test(t)) return true;
    if (/\bdo\s+you\s+(like|love|enjoy|hate|prefer)\b/.test(t)) return true;
    if (/\b(can\s+you|will\s+you)\s+(date|marry|kiss|hug|love)\b/.test(t)) return true;
    if (/^\s*(lol|lmao|haha|hehe|ok\s+thanks)[\s!.,?]*$/.test(t)) return true;
    return false;
}

const cases: Array<{ input: string; expected: boolean }> = [
    // SHOULD trigger — small talk
    { input: 'how are you ?', expected: true },
    { input: 'How are you doing', expected: true },
    { input: "what's up", expected: true },
    { input: 'sup', expected: true },
    { input: 'who are you', expected: true },
    { input: 'what are you', expected: true },
    { input: "what's your name", expected: true },
    { input: 'are you human', expected: true },
    { input: 'are you a bot', expected: true },
    { input: 'are you an AI', expected: true },
    { input: 'thanks', expected: true },
    { input: 'thank you', expected: true },
    { input: 'ok', expected: true },
    { input: 'noted', expected: true },
    { input: 'cool!', expected: true },
    { input: "you're great", expected: true },
    { input: 'tell me a joke', expected: true },
    { input: 'how is the weather', expected: true },
    { input: 'who won the cricket match', expected: true },
    { input: 'what is your favorite color', expected: true },
    { input: 'do you like music', expected: true },
    { input: 'lol', expected: true },

    // SHOULD NOT trigger — in-scope intents
    { input: 'how to renew my course', expected: false },
    { input: 'how to join live class', expected: false },
    { input: 'how to watch recordings', expected: false },
    { input: 'when is my next class', expected: false },
    { input: 'send me yesterday recording', expected: false },
    { input: 'how to pay', expected: false },
    { input: 'how to purchase a course', expected: false },
    { input: 'hi pmate', expected: false },                // covered by help-handler upstream
    { input: 'Tuesday 11 AM class', expected: false }      // recording specifier
];

let pass = 0, fail = 0;
for (const c of cases) {
    const got = isOutOfScopeQuestion(c.input);
    const ok = got === c.expected;
    if (ok) pass++; else fail++;
    console.log(`${ok ? 'OK  ' : 'FAIL'}  expected=${c.expected}  got=${got}  "${c.input}"`);
}
console.log(`\n${pass} passed, ${fail} failed.`);
process.exit(fail === 0 ? 0 : 1);
