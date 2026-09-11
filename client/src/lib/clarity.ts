/**
 * Microsoft Clarity — session replay and heatmaps for the marketing funnel.
 *
 * Loaded from code rather than a <script> in index.html on purpose: index.html
 * is served for EVERY route, so a tag there would also record the admin portal
 * and the student portal. Those screens show other people's phone numbers,
 * addresses, pregnancy details and payment history, and none of that belongs in
 * a third-party replay tool. Calling loadClarity() from the funnel page keeps
 * recording to the public pages Clarity is actually for.
 *
 * Off unless VITE_CLARITY_PROJECT_ID is set at BUILD time (Vite inlines env
 * vars into the bundle), so local and preview builds record nothing by default.
 */

const PROJECT_ID = import.meta.env.VITE_CLARITY_PROJECT_ID as string | undefined;

/** Marks the tag so a re-render or a client-side route change cannot load it twice. */
const SCRIPT_ID = 'ms-clarity-tag';

declare global {
    interface Window {
        clarity?: ((...args: unknown[]) => void) & { q?: unknown[] };
    }
}

export function clarityEnabled(): boolean {
    return Boolean(PROJECT_ID && PROJECT_ID.trim());
}

/**
 * Injects the Clarity tag once. Safe to call on every mount.
 *
 * Never throws: an analytics tag failing to load must not take a page that
 * sells something down with it.
 */
export function loadClarity(): void {
    try {
        if (!clarityEnabled()) return;
        if (typeof document === 'undefined') return;
        if (document.getElementById(SCRIPT_ID)) return;

        // The queue shim, so clarity(...) calls made before the tag finishes
        // downloading are replayed rather than thrown away.
        window.clarity = window.clarity || function (...args: unknown[]) {
            (window.clarity!.q = window.clarity!.q || []).push(args);
        } as Window['clarity'];

        const tag = document.createElement('script');
        tag.id = SCRIPT_ID;
        tag.async = true;
        tag.src = `https://www.clarity.ms/tag/${encodeURIComponent(PROJECT_ID!.trim())}`;
        document.head.appendChild(tag);
    } catch {
        // Deliberately silent: there is nothing a visitor can do about it, and
        // an analytics failure is not worth a console error on a checkout page.
    }
}

/**
 * Tags the current session with the funnel it belongs to.
 *
 * Only ever pass things that identify the PAGE, never the person — no name,
 * phone, email or address. Clarity is a marketing tool, not a place to put
 * customer records.
 */
export function clarityTag(key: string, value: string): void {
    try {
        if (!clarityEnabled()) return;
        window.clarity?.('set', key, value);
    } catch {
        /* see loadClarity */
    }
}
