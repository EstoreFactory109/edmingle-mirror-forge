import { Page } from '@playwright/test';

export const CREDENTIALS = {
    email: process.env.E2E_EMAIL || '',
    password: process.env.E2E_PASSWORD || '',
};

export function requireCredentials() {
    if (!CREDENTIALS.email || !CREDENTIALS.password) {
        throw new Error(
            'E2E_EMAIL / E2E_PASSWORD are not set. Add them to e2e/.env.e2e (local) or CI secrets.'
        );
    }
}

/**
 * Logs in via the email + password flow (the default login mode) and waits for
 * the student dashboard. Returns once authentication has settled.
 */
export async function loginWithPassword(page: Page) {
    requireCredentials();
    await page.goto('/auth/login');

    // Default mode is password; fill the email + password fields.
    await page.locator('#email').fill(CREDENTIALS.email);
    await page.locator('#password').fill(CREDENTIALS.password);
    // Scope to the form's submit button — `getByRole('button', {name: /sign in/i})`
    // also matches the "Sign in with Google" button on WebKit (strict-mode clash).
    await page.locator('button[type="submit"]').click();

    // Student lands on the dashboard on success.
    await page.waitForURL('**/student/dashboard', { timeout: 20_000 });
}

/** Reads a localStorage value in the page context. */
export async function getLocalStorage(page: Page, key: string): Promise<string | null> {
    return page.evaluate((k) => window.localStorage.getItem(k), key);
}
