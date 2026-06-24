import { defineConfig, devices } from '@playwright/test';
import { config as loadEnv } from 'dotenv';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

// ESM-safe __dirname (the package is "type": "module").
const __dirname = dirname(fileURLToPath(import.meta.url));

// Load local-only E2E settings (base URL + test credentials) if present.
// e2e/.env.e2e is gitignored; CI provides these via GitHub secrets instead.
loadEnv({ path: resolve(__dirname, 'e2e/.env.e2e') });

// The app under test. For a deterministic pre-deploy gate this should be a
// local prod-build instance + TEST database, or a dedicated staging URL.
// NEVER point destructive (signup/purchase) runs at production.
const baseURL = process.env.E2E_BASE_URL || 'http://localhost:8080';

export default defineConfig({
    testDir: './e2e/tests',
    // Fail CI if someone leaves test.only in a spec.
    forbidOnly: !!process.env.CI,
    retries: process.env.CI ? 2 : 0,
    workers: process.env.CI ? 1 : undefined,
    reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
    timeout: 60_000,
    expect: { timeout: 10_000 },
    use: {
        baseURL,
        trace: 'on-first-retry',
        screenshot: 'only-on-failure',
        video: 'retain-on-failure',
    },
    // Desktop browser + mobile (Android Chrome & iOS Safari) — covers
    // "browser (desktop and mobile)" and the mobile-web PWA ("the app").
    projects: [
        { name: 'desktop-chrome', use: { ...devices['Desktop Chrome'] } },
        { name: 'mobile-android', use: { ...devices['Pixel 5'] } },
        { name: 'mobile-ios', use: { ...devices['iPhone 13'] } },
    ],
});
