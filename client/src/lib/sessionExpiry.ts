import axios from 'axios';
import { store } from '@/store/store';
import { logout } from '@/store/slices/userSlice';
import { clearAllNextTokens } from '@/store/slices/nextTokenSlice';
import { toast } from 'sonner';

/**
 * Global "session expired" handling.
 *
 * The access-token JWT lives 30 days and there is no refresh flow, so it WILL
 * eventually expire. Without this, an expired token surfaces as a generic
 * "Payment failed" / silent error with no path back to a working state. This
 * installs a single fetch + axios interceptor that detects a token-auth failure
 * from our own API and cleanly logs the user out and routes them to /login.
 *
 * It deliberately keys off the EXACT messages our auth middleware returns for a
 * bad/expired token — NOT a bare 401 — so that a login endpoint rejecting wrong
 * credentials / a wrong OTP (also 401/400, but a different message) does NOT
 * bounce the user. See server/src/middleware/auth/auth.middleware.ts.
 */

// The two messages emitted by the server auth middleware for token failures.
const TOKEN_FAILURE = /invalid or expired token|authentication required/i;

let handling = false;

function clearSession(): void {
    try {
        localStorage.removeItem('user');
        localStorage.removeItem('authToken');
    } catch { /* ignore */ }
    try {
        store.dispatch(logout());
        store.dispatch(clearAllNextTokens());
    } catch { /* ignore */ }
}

/** Clear the session and send the user to login (once). */
export function handleSessionExpired(): void {
    if (handling) return;
    handling = true;

    clearSession();

    // Already on an auth screen — just clear, don't bounce (avoids redirect loops).
    if (window.location.pathname.startsWith('/auth')) {
        handling = false;
        return;
    }

    toast.error('Your session has expired. Please log in again.');
    // Hard redirect so all in-memory state resets cleanly. The page reload also
    // resets this module's `handling` flag.
    setTimeout(() => window.location.assign('/auth/login'), 600);
}

function messageOf(body: any): string {
    if (!body || typeof body !== 'object') return '';
    return String(body.message || body.error || '');
}

/** Install fetch + axios response interceptors. Idempotent. */
export function installAuthInterceptors(): void {
    if (typeof window === 'undefined') return;

    // ---- fetch: covers raw fetch(), fetchWithCredentials(), and postJSON() ----
    if (window.fetch && !(window as any).__authFetchPatched) {
        const original = window.fetch.bind(window);
        window.fetch = async (...args: Parameters<typeof fetch>): Promise<Response> => {
            const res = await original(...args);
            // Inspect a clone so we never consume the body the caller will read.
            if (res.status === 401) {
                res.clone().json()
                    .then((body) => {
                        if (TOKEN_FAILURE.test(messageOf(body))) handleSessionExpired();
                    })
                    .catch(() => { /* non-JSON 401 — ignore */ });
            }
            return res;
        };
        (window as any).__authFetchPatched = true;
    }

    // ---- axios: covers the few axios.* call sites (defensive / future-proof) ----
    if (!(axios as any).__authInterceptorInstalled) {
        axios.interceptors.response.use(
            (r) => r,
            (error) => {
                const res = error?.response;
                if (res?.status === 401 && TOKEN_FAILURE.test(messageOf(res.data))) {
                    handleSessionExpired();
                }
                return Promise.reject(error);
            },
        );
        (axios as any).__authInterceptorInstalled = true;
    }
}
