import { test, expect } from '@playwright/test';
import { loginWithPassword, getLocalStorage } from './helpers';

/**
 * Regression guard for the "localhost temporary user id" problem.
 *
 * `tempUserId` is a localStorage key set only during the Google signup ->
 * mandatory-info flow. A stale value must never:
 *   - linger after a normal email/password login, or
 *   - cause a logged-in student to be bounced to /auth/mandatory-info.
 *
 * These checks run on desktop AND mobile projects.
 */
test.describe('tempUserId / localhost session integrity', () => {
    test('no tempUserId lingers after a normal login @smoke', async ({ page }) => {
        await loginWithPassword(page);
        const tempUserId = await getLocalStorage(page, 'tempUserId');
        expect(tempUserId, 'tempUserId must not be present after password login').toBeNull();
    });

    test('a pre-existing stale tempUserId does not survive login @smoke', async ({ page }) => {
        // Simulate a stale temp id left over in the browser, then log in.
        await page.goto('/auth/login');
        await page.evaluate(() => window.localStorage.setItem('tempUserId', 'stale-temp-id-123'));

        await loginWithPassword(page);

        // StudentLayout clears a stale tempUserId in an effect once the dashboard
        // mounts — wait for that to happen (fails if it never clears).
        await expect
            .poll(() => getLocalStorage(page, 'tempUserId'), {
                message: 'a stale tempUserId must be cleared after login, not used',
                timeout: 10_000,
            })
            .toBeNull();
    });

    test('logged-in student is not bounced to mandatory-info @smoke', async ({ page }) => {
        await loginWithPassword(page);
        await page.goto('/student/dashboard');
        // The dashboard keeps background API activity alive, so networkidle is
        // not a stable readiness signal. Wait for the route and its visible
        // heading instead.
        await page.waitForURL('**/student/dashboard', { timeout: 20_000 });
        await expect(page.getByRole('heading', { name: /welcome back/i })).toBeVisible({ timeout: 20_000 });
        // The stale-tempUserId bug used to redirect here; assert it does not.
        await expect(page).not.toHaveURL(/\/auth\/mandatory-info/);

        const userRaw = await getLocalStorage(page, 'user');
        const user = JSON.parse(userRaw as string);
        // The real user id must be used — never a temp/guest placeholder.
        expect(String(user.userId)).not.toContain('temp');
        expect(String(user.userId)).not.toContain('guest');
    });
});
