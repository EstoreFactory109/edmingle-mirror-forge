import { test, expect } from '@playwright/test';
import { loginWithPassword, getLocalStorage } from './helpers';

// Non-destructive: logs in an existing test account. Runs on every project
// (desktop-chrome, mobile-android, mobile-ios) so we verify both desktop and
// mobile browser behaviour.
test.describe('Login (email + password)', () => {
    test('logs in and lands on the student dashboard @smoke', async ({ page }) => {
        await loginWithPassword(page);
        await expect(page).toHaveURL(/\/student\/dashboard/);
    });

    test('persists the authenticated session (token + user) @smoke', async ({ page }) => {
        await loginWithPassword(page);

        const authToken = await getLocalStorage(page, 'authToken');
        const userRaw = await getLocalStorage(page, 'user');
        expect(authToken, 'authToken should be stored after login').toBeTruthy();
        expect(userRaw, 'user object should be stored after login').toBeTruthy();

        const user = JSON.parse(userRaw as string);
        expect(user.userId, 'user.userId should be present').toBeTruthy();
        expect(user.email?.toLowerCase()).toBe((process.env.E2E_EMAIL || '').toLowerCase());
        expect(user.role).toBe('student');
    });

    test('session survives a reload (stays on dashboard) @smoke', async ({ page }) => {
        await loginWithPassword(page);
        await page.reload();
        await expect(page).toHaveURL(/\/student\/dashboard/);
    });
});
