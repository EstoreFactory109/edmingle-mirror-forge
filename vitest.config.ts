import { defineConfig } from 'vitest/config';
import { resolve } from 'path';

const serverSrc = resolve(__dirname, 'server/src');
const serverTypes = resolve(__dirname, 'server/Types');

// Mirror the tsconfig path aliases so tests import the same way the source does
// (`@/...` -> server/src, `@Types/...` -> server/Types). The @Types rule is
// listed first; the @/ rule requires a slash right after @, so it never
// swallows @Types or @scope/pkg specifiers.
export default defineConfig({
    resolve: {
        alias: [
            { find: /^@Types\/(.*)/, replacement: `${serverTypes}/$1` },
            { find: /^@\/(.*)/, replacement: `${serverSrc}/$1` },
        ],
    },
    test: {
        globals: true,
        environment: 'node',
        // Assertion-based suites only. Server automation suites, plus pure-logic
        // client utils (e.g. enrollmentExpiry) which stay framework-free so they
        // run in this node environment. The legacy console.log scripts under
        // tests/unit_testing are left untouched / unran.
        include: [
            'server/src/tests/automation/**/*.test.ts',
            // Deploy-gating regression guards (e.g. payment auth). These run in the
            // same `pnpm test` step the CI `test` job blocks build/deploy on.
            'server/src/tests/regression/**/*.test.ts',
            // Isolated integration tests that run routes in-process against an
            // in-memory MongoDB (no real DB, no network). E.g. the signup flow.
            'server/src/tests/integration/**/*.test.ts',
            // Pure-logic unit tests: no DB, no network, no Express. Deliberately a
            // separate directory from the legacy tests/unit_testing scripts above,
            // which are console.log-driven and not assertion-based.
            'server/src/tests/unit/**/*.test.ts',
            'client/src/utils/**/*.test.ts',
        ],
        // Each file gets an isolated module registry so mongoose model
        // re-registration across files doesn't throw OverwriteModelError.
        isolate: true,
        /**
         * Retry a failed test twice before reporting it.
         *
         * This is a MITIGATION, not a fix. Roughly one full-suite run in three
         * fails, and it is a DIFFERENT test every time — funnelRegister,
         * funnel-phone-otp, batch update, the Razorpay webhook guard — all
         * integration tests that spin up their own in-memory MongoDB. Each
         * passes reliably when its file is run alone, so the raciness is
         * between files rather than in any one of them. One observed failure
         * sat at exactly 5009ms (the 5s default timeout); another failed in
         * 38ms, so there is more than one cause.
         *
         * Left unmitigated this gates `build-and-deploy` and has already
         * blocked production for days at a time, which is a worse outcome than
         * a retried flake. A genuine regression still fails all three attempts.
         *
         * Removing this line is the correct end state once the underlying
         * cross-file interference is found.
         */
        retry: 2,
    },
});
