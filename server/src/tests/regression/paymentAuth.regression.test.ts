import { describe, test, expect } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

/**
 * REGRESSION GUARD — "Invalid or expired token" during payment.
 *
 * This bug bit twice and is invisible to ordinary unit tests because it's a
 * *missing config*, not a thrown error. Two independent defects combined:
 *
 *   1. CLIENT: the checkout page called the payment API with a bare request that
 *      attached neither the `Authorization: Bearer <token>` header nor cookie
 *      credentials, so the server rejected it as "Invalid or expired token".
 *
 *   2. SERVER: the `accessToken` auth cookie was set with no `maxAge`, making it
 *      a SESSION cookie that dies on browser close while the JWT inside is valid
 *      for 30 days — so returning users authenticated with an absent cookie.
 *
 * These assertions are intentionally STRICT and source-level: they fail the
 * `pnpm test` step (which the CI `test` job gates build + deploy on), so the
 * regression can never reach production again. If you legitimately change the
 * auth model, update these guards deliberately — do not loosen them to go green.
 */

const __dirname = dirname(fileURLToPath(import.meta.url));

function findRepoRoot(start: string): string {
    let dir = start;
    for (let i = 0; i < 10; i++) {
        if (existsSync(resolve(dir, 'package.json')) && existsSync(resolve(dir, 'server/src'))) {
            return dir;
        }
        dir = resolve(dir, '..');
    }
    throw new Error('Could not locate repo root from ' + start);
}

const repoRoot = findRepoRoot(__dirname);
const read = (rel: string): string => readFileSync(resolve(repoRoot, rel), 'utf8');

// Return the substring from `openIdx` (which must point at `open`) up to and
// including its matching close char, honoring nesting.
function matchedBlock(src: string, openIdx: number, open: string, close: string): string {
    let depth = 0;
    for (let i = openIdx; i < src.length; i++) {
        if (src[i] === open) depth++;
        else if (src[i] === close) {
            depth--;
            if (depth === 0) return src.slice(openIdx, i + 1);
        }
    }
    throw new Error(`Unbalanced "${open}${close}" starting at index ${openIdx}`);
}

// ---------------------------------------------------------------------------
// 1) SERVER: every place that SETS the `accessToken` cookie must give it a
//    non-zero maxAge (i.e. it must NOT be a session cookie).
// ---------------------------------------------------------------------------
describe('auth cookie must outlive the browser session (maxAge present)', () => {
    // Every controller that issues a login/session `accessToken` cookie.
    const CONTROLLERS = [
        'server/src/controller/student.controller.ts',
        'server/src/controller/admin.controller.ts',
        'server/src/controller/trainer.controller.ts',
        'server/src/controller/common.controller.ts',
        'server/src/controller/googleAuth.controller.ts',
        'server/src/controller/impersonation.controller.ts',
    ];

    // Matches `.cookie("accessToken", <value>, <optionsVar>)` in any quote/spacing
    // style and captures the options-object variable name (group 1).
    const SET_CALL = /\.cookie\(\s*["']accessToken["']\s*,\s*[^,)]+,\s*([A-Za-z_$][\w$]*)\s*\)/g;

    // The known set-cookie call sites today. If a NEW login flow is added without
    // a maxAge, the per-site check below fails; if the scan itself silently stops
    // matching (e.g. a refactor), this count drops and fails here. Either way the
    // guard can't be defeated by accident. Bump deliberately when adding a flow.
    // 12 = the 10 pre-existing flows plus the two funnel flows added with the
    // marketing funnel: POST /student/funnel-register (passwordless signup) and
    // POST /student/funnel-profile (which re-mints the token when a placeholder
    // email is replaced, since the JWT is keyed on email).
    const EXPECTED_TOTAL_SET_SITES = 12;

    let totalSetSites = 0;

    for (const file of CONTROLLERS) {
        test(`${file}: every accessToken cookie has a non-zero maxAge`, () => {
            const src = read(file);
            const matches = [...src.matchAll(SET_CALL)];

            // Each controller in the list genuinely sets the cookie at least once.
            expect(
                matches.length,
                `Expected at least one \`.cookie("accessToken", …)\` in ${file}. ` +
                `If this flow was removed, drop it from CONTROLLERS and update EXPECTED_TOTAL_SET_SITES.`,
            ).toBeGreaterThan(0);

            for (const m of matches) {
                totalSetSites++;
                const optsVar = m[1];
                const callIndex = m.index ?? 0;

                // Find the nearest preceding `const <optsVar> = {` declaration.
                const declRe = new RegExp(`const\\s+${optsVar}\\s*=\\s*\\{`, 'g');
                let declBraceIdx = -1;
                for (const d of src.matchAll(declRe)) {
                    const idx = d.index ?? -1;
                    if (idx !== -1 && idx < callIndex) {
                        declBraceIdx = src.indexOf('{', idx);
                    }
                }
                expect(
                    declBraceIdx,
                    `Could not find the \`${optsVar}\` options object preceding a ` +
                    `.cookie("accessToken", …, ${optsVar}) call in ${file}.`,
                ).toBeGreaterThan(-1);

                const optionsBlock = matchedBlock(src, declBraceIdx, '{', '}');

                // maxAge must be present...
                expect(
                    optionsBlock,
                    `The \`${optsVar}\` cookie options used for accessToken in ${file} is ` +
                    `MISSING \`maxAge\`. A session cookie expires on browser close while ` +
                    `the JWT lives 30 days, which causes "Invalid or expired token" for ` +
                    `returning users. Add e.g. \`maxAge: 30 * 24 * 60 * 60 * 1000\`.`,
                ).toMatch(/maxAge\s*:/);

                // ...and must not be a zero / falsy lifetime.
                const valMatch = optionsBlock.match(/maxAge\s*:\s*([^,}\n]+)/);
                const rawVal = (valMatch?.[1] ?? '').trim();
                expect(
                    rawVal,
                    `\`maxAge\` for accessToken in ${file} has no value.`,
                ).not.toBe('');
                expect(
                    ['0', 'undefined', 'null', 'false'].includes(rawVal),
                    `\`maxAge\` for accessToken in ${file} resolves to "${rawVal}", which is ` +
                    `not a real cookie lifetime. Set a positive duration.`,
                ).toBe(false);
                expect(
                    /\d/.test(rawVal),
                    `\`maxAge\` for accessToken in ${file} ("${rawVal}") should be a positive ` +
                    `numeric duration in milliseconds.`,
                ).toBe(true);
            }
        });
    }

    test(`all ${EXPECTED_TOTAL_SET_SITES} known accessToken set-sites were scanned`, () => {
        // Guards against the regex silently matching nothing (false green).
        expect(
            totalSetSites,
            `Expected to scan ${EXPECTED_TOTAL_SET_SITES} accessToken set-sites but found ` +
            `${totalSetSites}. If you added/removed a login flow, update ` +
            `EXPECTED_TOTAL_SET_SITES and CONTROLLERS together.`,
        ).toBe(EXPECTED_TOTAL_SET_SITES);
    });
});

// ---------------------------------------------------------------------------
// 2) CLIENT: every payment API call (createOrder + verifyPayment) on every
//    checkout surface must carry auth — a Bearer token AND credentials — so it
//    never depends on a (possibly stale/absent) cookie alone.
// ---------------------------------------------------------------------------
describe('checkout payment requests must send auth (Bearer token + credentials)', () => {
    // The LIVE payment surfaces — the components that actually call the Razorpay
    // create-order / verify endpoints in the routed app:
    //   - PayButton: used by the routed /checkout page (client/src/pages/checkout.tsx).
    //   - RenewalPayment: the routed /renew page.
    // (There is intentionally NO dead checkout component here — if you add a new
    //  payment surface, add it to this list so it's held to the same standard.)
    const PAYMENT_PAGES = [
        'client/src/components/PayButton.tsx',
        'client/src/pages/RenewalPayment.tsx',
    ];

    const ENDPOINTS = ['createOrder', 'verifyPayment'] as const;

    // Wrapper helpers that, by contract, attach the Bearer token + credentials
    // themselves — so a call routed through them is authenticated even though the
    // call site carries no inline auth markers.
    //   - fetchWithCredentials / postJSON live in client/src/lib/utils.ts.
    //   - PayButton defines its own local postJSON (also attaches both).
    const AUTH_WRAPPERS = ['postJSON', 'fetchWithCredentials'];

    const hasBearer = (s: string) => /Authorization|Bearer/.test(s);
    const hasCredentials = (s: string) =>
        /withCredentials\s*:\s*true/.test(s) || /credentials\s*:\s*['"]include['"]/.test(s);
    const usesAuthConfigVar = (s: string) => /authConfig/.test(s);

    // Identify the call expression wrapping `endpointIdx` and which function makes
    // it. Returns { fn, text } where fn is one of postJSON/fetchWithCredentials/
    // axios.post/fetch.
    function enclosingCall(src: string, endpointIdx: number): { fn: string; text: string } {
        const before = src.slice(0, endpointIdx);
        const candidates = ['postJSON(', 'fetchWithCredentials(', 'axios.post(', 'fetch('];
        let bestFn = '';
        let bestIdx = -1;
        for (const c of candidates) {
            const i = before.lastIndexOf(c);
            if (i > bestIdx) {
                bestIdx = i;
                bestFn = c.slice(0, -1); // drop trailing '('
            }
        }
        expect(
            bestIdx,
            `Could not find a postJSON/fetchWithCredentials/axios.post/fetch call wrapping the payments endpoint usage.`,
        ).toBeGreaterThan(-1);
        const openParen = src.indexOf('(', bestIdx);
        return { fn: bestFn, text: matchedBlock(src, openParen, '(', ')') };
    }

    // For a wrapper used in a file, prove it actually attaches auth: either it's a
    // local definition in this file that sets Bearer + credentials, or it's
    // imported from the trusted central helper (client/src/lib/utils.ts).
    function assertWrapperAttachesAuth(fileSrc: string, wrapper: string, file: string): void {
        // Local definition: `function postJSON(` or `const postJSON = (`/async (...) => ...
        const localDefRe = new RegExp(`(function\\s+${wrapper}\\s*\\(|const\\s+${wrapper}\\s*=)`);
        const localDef = localDefRe.exec(fileSrc);
        if (localDef) {
            // Slice a generous window after the definition and assert both markers.
            const body = fileSrc.slice(localDef.index, localDef.index + 600);
            expect(
                hasBearer(body) && hasCredentials(body),
                `${file} defines its own \`${wrapper}\` but it does NOT attach both a Bearer ` +
                `token and credentials. Every payment request depends on this — fix the wrapper.`,
            ).toBe(true);
            return;
        }
        // Otherwise it must be imported from the central, trusted helper.
        const importsFromUtils = new RegExp(
            `import[\\s\\S]*\\b${wrapper}\\b[\\s\\S]*from\\s*['"]@/lib/utils['"]`,
        ).test(fileSrc);
        expect(
            importsFromUtils,
            `${file} uses \`${wrapper}\` but neither defines it locally with auth nor imports ` +
            `it from '@/lib/utils'. Cannot prove payment requests are authenticated.`,
        ).toBe(true);
    }

    for (const page of PAYMENT_PAGES) {
        for (const endpoint of ENDPOINTS) {
            test(`${page}: ${endpoint} call sends a Bearer token + credentials`, () => {
                const src = read(page);
                const marker = `API_ENDPOINTS.payments.${endpoint}`;
                const idx = src.indexOf(marker);

                expect(
                    idx,
                    `${page} does not call ${marker}. If this surface no longer makes that ` +
                    `payment call, remove it from PAYMENT_PAGES.`,
                ).toBeGreaterThan(-1);

                const { fn, text } = enclosingCall(src, idx);

                let authenticated: boolean;
                if (AUTH_WRAPPERS.includes(fn)) {
                    // Routed through an auth-attaching wrapper — verify the wrapper.
                    assertWrapperAttachesAuth(src, fn, page);
                    authenticated = true;
                } else {
                    // Raw fetch/axios — auth must be inline (or via authConfig).
                    authenticated = usesAuthConfigVar(text) || (hasBearer(text) && hasCredentials(text));
                }

                expect(
                    authenticated,
                    `The ${endpoint} request in ${page} is NOT authenticated. It must attach ` +
                    `the Bearer token AND credentials — inline, via an authConfig object, or via ` +
                    `an auth-attaching wrapper (postJSON/fetchWithCredentials). Relying on the ` +
                    `cookie alone breaks for PWA standalone, returning users, and stale cookies ` +
                    `— surfacing as "Invalid or expired token".\n\nCall (${fn}):\n${text}`,
                ).toBe(true);
            });
        }
    }

    // Pages that delegate all payment to <PayButton> (the authenticated Express
    // path) instead of calling a payment endpoint themselves. Guards against any
    // of them being swapped back to an unauthenticated / legacy payment path
    // (e.g. the retired Supabase PaymentService).
    const PAYBUTTON_DELEGATES = [
        'client/src/pages/checkout.tsx',
        'client/src/pages/student/Subscriptions.tsx',
    ];
    for (const page of PAYBUTTON_DELEGATES) {
        test(`${page} delegates payment to <PayButton>`, () => {
            const src = read(page);
            expect(src, `${page} must use <PayButton> for payment.`).toMatch(/PayButton/);
            // And must NOT resurrect the legacy Supabase payment service.
            expect(
                src,
                `${page} must not use the retired Supabase PaymentService.`,
            ).not.toMatch(/PaymentService/);
        });
    }
});

// ---------------------------------------------------------------------------
// 3) CLIENT: login flows must persist the REAL JWT into localStorage 'user'.
//    getAccessToken() reads localStorage 'user'.accessToken to build the Bearer
//    header — the ONLY auth that works in PWA standalone (cookies often aren't
//    sent there). If a flow stores a placeholder STRING instead of the server's
//    token, that user silently sends an invalid Bearer and hits "Invalid or
//    expired token" at payment. (This is exactly what the Google buttons did.)
// ---------------------------------------------------------------------------
describe('login flows must store a real token, never a placeholder string', () => {
    const LOGIN_FILES = [
        'client/src/components/student/GoogleLoginButton.tsx',
        'client/src/components/student/GoogleSignUpButton.tsx',
        'client/src/contexts/AuthContext.tsx',
    ];

    for (const file of LOGIN_FILES) {
        test(`${file}: does not assign a hard-coded string to accessToken`, () => {
            const src = read(file);
            // Find any `accessToken: '...'` / `accessToken: "..."` / backtick literal.
            // A real token always comes from a variable/response field, never a literal.
            const literalAssign = src.match(/accessToken\s*:\s*(['"`])[^'"`]*\1/);
            expect(
                literalAssign,
                `${file} assigns a STRING LITERAL to accessToken (${literalAssign?.[0]}). ` +
                `Store the real JWT from the server response instead — a placeholder makes ` +
                `getAccessToken() return junk, breaking payment auth in PWA standalone mode.`,
            ).toBeNull();
        });
    }

    test('Google buttons store the token from the server response', () => {
        for (const file of [
            'client/src/components/student/GoogleLoginButton.tsx',
            'client/src/components/student/GoogleSignUpButton.tsx',
        ]) {
            const src = read(file);
            expect(
                src,
                `${file} must set accessToken from the server response (response.data.data.accessToken).`,
            ).toMatch(/accessToken\s*:\s*response\.data\.data\.accessToken/);
        }
    });
});
