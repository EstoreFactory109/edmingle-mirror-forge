// Helpers to round-trip a post-auth redirect target through login/signup/OTP/Google flows.
// Stored in sessionStorage so it survives page navigations during auth but doesn't leak across tabs/sessions.
// Always validated as a safe relative path (no protocol, no //) to prevent open redirects.

const KEY = 'auth_return_to';

function isSafeRelative(path: string | null | undefined): path is string {
    return !!path && path.startsWith('/') && !path.startsWith('//');
}

/**
 * Reads ?returnTo=<path> from the current URL and stashes it for later auth-success handlers.
 * Call on mount of pages that may receive the returnTo query param (Login, Signup).
 */
export function stashReturnToFromUrl(): void {
    const params = new URLSearchParams(window.location.search);
    const returnTo = params.get('returnTo');
    if (isSafeRelative(returnTo)) {
        sessionStorage.setItem(KEY, returnTo);
    }
}

/**
 * Returns the stashed returnTo (if any) and clears it. Call from auth success handlers
 * to decide whether to override the default role-based redirect.
 */
export function popReturnTo(): string | null {
    const v = sessionStorage.getItem(KEY);
    if (!v) return null;
    sessionStorage.removeItem(KEY);
    return isSafeRelative(v) ? v : null;
}
