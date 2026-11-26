/**
 * Ad attribution captured on the FIRST page load and kept until sign-up.
 *
 * Why this exists: sign-up used to read utm_* and fbclid from the CURRENT
 * `location.search`. The funnel's own steps carry the query along, but any
 * hop that does not — a legacy redirect, the login gate, a deep link opened
 * later from WhatsApp, a visit to another page first — loses them. Prod data:
 * of 69 ₹99 buyers, 2 had a UTM and 1 had a gclid. (Most of that loss is
 * upstream: the www site's links to the funnel carry no query string at all.)
 *
 * Values are only ever overwritten by a newer NON-empty value, so a later
 * internal navigation without params cannot erase the ad click.
 *
 * Pure functions over injected storage/cookie so they run under node tests.
 */

export const ATTRIBUTION_KEY = 'p101LandingAttribution';
/** Pre-existing key; still read so visitors captured before this change keep their gclid. */
export const LEGACY_GCLID_KEY = 'p101Gclid';

export const ATTRIBUTION_PARAMS = [
    'gclid', 'gbraid', 'wbraid', 'fbclid',
    'utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term',
] as const;

export type AttributionParam = typeof ATTRIBUTION_PARAMS[number];
export type LandingAttribution = Partial<Record<AttributionParam, string>>;

export interface KeyValueStore {
    getItem(key: string): string | null;
    setItem(key: string, value: string): void;
}

const MAX_LEN = 500;

export function readStoredAttribution(store: KeyValueStore | null): LandingAttribution {
    if (!store) return {};
    try {
        const parsed = JSON.parse(store.getItem(ATTRIBUTION_KEY) ?? '{}');
        const out: LandingAttribution = {};
        for (const key of ATTRIBUTION_PARAMS) {
            if (typeof parsed?.[key] === 'string' && parsed[key]) out[key] = parsed[key];
        }
        if (!out.gclid) {
            const legacy = store.getItem(LEGACY_GCLID_KEY);
            if (legacy) out.gclid = legacy;
        }
        return out;
    } catch {
        return {};
    }
}

/** Merges this URL's params into storage. Returns what is stored afterwards. */
export function captureAttribution(search: string, store: KeyValueStore | null): LandingAttribution {
    const current = readStoredAttribution(store);
    let params: URLSearchParams;
    try {
        params = new URLSearchParams(search);
    } catch {
        return current;
    }
    let changed = false;
    for (const key of ATTRIBUTION_PARAMS) {
        const value = (params.get(key) ?? '').trim().slice(0, MAX_LEN);
        if (value && current[key] !== value) {
            current[key] = value;
            changed = true;
        }
    }
    if (changed && store) {
        try {
            store.setItem(ATTRIBUTION_KEY, JSON.stringify(current));
            // Kept in step for any old reader of the legacy key.
            if (current.gclid) store.setItem(LEGACY_GCLID_KEY, current.gclid);
        } catch {
            // Storage can be full or blocked; tracking must never break the page.
        }
    }
    return current;
}

/**
 * The gclid from Google's own first-party cookie.
 *
 * The www marketing site runs the GTM conversion linker, which writes
 * `_gcl_aw=GCL.<timestamp>.<gclid>` on `.pregnancy101.in`. That cookie is
 * shared with app.pregnancy101.in, so it survives the hop between the two
 * sites even when the link itself carries no query string.
 */
export function gclidFromCookie(cookie: string): string {
    const match = cookie.match(/(?:^|;\s*)_gcl_aw=([^;]*)/);
    if (!match) return '';
    let value: string;
    try {
        value = decodeURIComponent(match[1]);
    } catch {
        value = match[1];
    }
    const parts = value.split('.');
    // GCL.<ts>.<gclid> — the gclid itself may not contain dots, but be lenient.
    return parts.length >= 3 && parts[0] === 'GCL' ? parts.slice(2).join('.') : '';
}

/** Best available gclid: captured from a URL first, then the shared cookie. */
export function resolveGclid(stored: LandingAttribution, cookie: string): string {
    return stored.gclid || gclidFromCookie(cookie) || '';
}
