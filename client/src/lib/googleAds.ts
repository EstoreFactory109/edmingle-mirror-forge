const SENT_PURCHASES_KEY = 'p101GoogleAdsPurchaseIds';

type DataLayerEntry = Record<string, unknown>;

declare global {
    interface Window {
        dataLayer?: DataLayerEntry[];
    }
}

/** Pushes the funnel purchase event once per real payment in this browser. */
export function pushP101DemoPurchase(value: number, currency: string, transactionId: string): void {
    if (!transactionId) return;

    let sent: string[] = [];
    try {
        sent = JSON.parse(sessionStorage.getItem(SENT_PURCHASES_KEY) ?? '[]');
    } catch {
        // Tracking must never interrupt checkout, including in private mode.
    }
    if (sent.includes(transactionId)) return;

    window.dataLayer = window.dataLayer || [];
    window.dataLayer.push({
        event: 'p101_demo_purchase',
        value,
        currency,
        transaction_id: transactionId,
    });

    try {
        sessionStorage.setItem(SENT_PURCHASES_KEY, JSON.stringify([...sent, transactionId]));
    } catch {
        // The dataLayer event has already been sent; storage is only deduping.
    }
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
