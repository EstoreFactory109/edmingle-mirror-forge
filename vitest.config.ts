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
        // Only the new, assertion-based automation suites. The legacy files under
        // tests/unit_testing are console.log scripts (no assertions) and are left
        // untouched / unran.
        include: ['server/src/tests/automation/**/*.test.ts'],
        // Each file gets an isolated module registry so mongoose model
        // re-registration across files doesn't throw OverwriteModelError.
        isolate: true,
    },
});
