const SENT_PURCHASES_KEY = 'p101GoogleAdsPurchaseIds';
const SENT_CONVERSIONS_KEY = 'p101GoogleAdsConversionIds';

type DataLayerEntry = Record<string, unknown>;

declare global {
    interface Window {
        dataLayer?: DataLayerEntry[];
        gtag?: (...args: unknown[]) => void;
    }
}

const alreadySent = (storageKey: string, transactionId: string): boolean => {
    try {
        const sent: string[] = JSON.parse(sessionStorage.getItem(storageKey) ?? '[]');
        return sent.includes(transactionId);
    } catch {
        // Tracking must never interrupt checkout, including in private mode.
        return false;
    }
};

const markSent = (storageKey: string, transactionId: string): void => {
    try {
        const sent: string[] = JSON.parse(sessionStorage.getItem(storageKey) ?? '[]');
        sessionStorage.setItem(storageKey, JSON.stringify([...sent, transactionId]));
    } catch {
        // The event has already been sent; storage is only deduping.
    }
};

/** Pushes the funnel purchase event once per real payment in this browser. */
export function pushP101DemoPurchase(value: number, currency: string, transactionId: string): void {
    if (!transactionId || alreadySent(SENT_PURCHASES_KEY, transactionId)) return;

    window.dataLayer = window.dataLayer || [];
    window.dataLayer.push({
        event: 'p101_demo_purchase',
        value,
        currency,
        transaction_id: transactionId,
    });

    markSent(SENT_PURCHASES_KEY, transactionId);
}

/**
 * Fires the Google Ads "Purchase – ₹99 Demo" conversion directly via gtag.js
 * (loaded in index.html for AW-11500261787), independent of whatever is or
 * isn't configured in the GTM container — so the conversion is reported even
 * if the p101_demo_purchase dataLayer event above has no matching GTM tag.
 */
export function pushP101GoogleAdsConversion(value: number, currency: string, transactionId: string): void {
    if (!transactionId || alreadySent(SENT_CONVERSIONS_KEY, transactionId)) return;
    if (typeof window.gtag !== 'function') return;

    window.gtag('event', 'conversion', {
        send_to: 'AW-11500261787/YiKACOmZ_owdEJuj4Osq',
        value,
        currency,
        transaction_id: transactionId,
    });

    markSent(SENT_CONVERSIONS_KEY, transactionId);
}

const GCLID_KEY = 'p101Gclid';

/**
 * Remembers the ad click id from the landing URL. Client-side redirects and
 * route changes drop the query string, so without this the gclid is gone by
 * the time the visitor pays.
 */
export function captureGclid(): void {
    try {
        const gclid = new URLSearchParams(window.location.search).get('gclid');
        if (gclid) localStorage.setItem(GCLID_KEY, gclid);
    } catch {
        // Storage can be blocked; the URL parameter still reaches the Google tag.
    }
}

/** The ad click id captured on landing, for the server to store with the lead. */
export function readGclid(): string {
    try {
        return localStorage.getItem(GCLID_KEY) ?? '';
    } catch {
        return '';
    }
}

/**
 * Enhanced Conversions: hands the tag the buyer's phone (E.164) so Google can
 * match a conversion to the ad click even without a cookie. gtag hashes it
 * itself before it leaves the browser. Set once per page; every later
 * conversion on the page uses it.
 */
export function setGoogleAdsUserPhone(phone: string | null | undefined): void {
    const digits = (phone ?? '').replace(/\D/g, '');
    if (!digits || typeof window.gtag !== 'function') return;
    try {
        window.gtag('set', 'user_data', { phone_number: `+${digits}` });
    } catch {
        // Tracking must never interrupt checkout.
    }
}
