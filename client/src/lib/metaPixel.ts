/**
 * Browser copies of the funnel's Meta conversions.
 *
 * The server sends the same events through the Conversions API (see the
 * server's funnelConversions), because a UPI payment often finishes in the
 * GPay/PhonePe app and never comes back to this page. Each browser event
 * carries the SAME event id as its server copy, so Meta counts one.
 *
 * Every event goes out twice: the standard name, and a neutral custom twin
 * (`p101_signup`, `p101_step2`). If Meta classes the site as health and
 * restricts `Purchase`, the ads can still optimise on the twin.
 */

import { readStoredAttribution } from '@/lib/landingAttribution';

type Fbq = (...args: unknown[]) => void;

const SENT_KEY = 'p101MetaEventIds';

const fbq = (): Fbq | null => {
    const fn = (window as unknown as { fbq?: Fbq }).fbq;
    return typeof fn === 'function' ? fn : null;
};

/** Once per event id in this tab: the poll and the Razorpay handler both report the ₹99. */
const claim = (eventId: string): boolean => {
    try {
        const sent: string[] = JSON.parse(sessionStorage.getItem(SENT_KEY) ?? '[]');
        if (sent.includes(eventId)) return false;
        sessionStorage.setItem(SENT_KEY, JSON.stringify([...sent, eventId]));
    } catch {
        // Private mode: send anyway; Meta's own event-id dedupe still applies.
    }
    return true;
};

/** @returns true when fbq was called just now. */
const send = (standard: string | null, custom: string, eventId: string, data: Record<string, unknown>): boolean => {
    const track = fbq();
    if (!track || !eventId || !claim(`${custom}:${eventId}`)) return false;
    try {
        if (standard) track('track', standard, data, { eventID: eventId });
        track('trackCustom', custom, data, { eventID: eventId });
        return true;
    } catch {
        // Tracking must never interrupt the funnel.
        return false;
    }
};

/** Same label the server's CAPI copy sends (DEMO_CONTENT_NAME on the server). */
export const DEMO_CONTENT_NAME = 'Prenatal Onwards 99 Demo';

/** Phone captured. `eventId` is the funnel lead id the register call returns. */
export function trackFunnelLead(eventId: string | null | undefined): void {
    if (eventId) send('Lead', 'p101_signup', eventId, { value: 0, currency: 'INR' });
}

/**
 * ₹99 paid. `eventId` is the Razorpay `sub_…` id.
 * @returns true when the pixel was called just now.
 */
export function trackFunnelDemoPurchase(eventId: string | null | undefined, value: number, currency = 'INR'): boolean {
    if (!eventId) return false;
    return send('Purchase', 'p101_step2', eventId, { value, currency, content_name: DEMO_CONTENT_NAME });
}

/** Meta's browser id cookies, for the server events to match on. */
export function readMetaCookies(): { fbp: string; fbc: string } {
    const cookie = (name: string) => {
        try {
            const match = document.cookie.match(new RegExp(`(?:^|; )${name}=([^;]*)`));
            return match ? decodeURIComponent(match[1]) : '';
        } catch {
            return '';
        }
    };
    let fbc = cookie('_fbc');
    if (!fbc) {
        // The pixel only writes _fbc after it loads; an ad click's fbclid is
        // enough to build the same value (fb.1.<ms>.<fbclid>).
        // Prefer this URL's, else the one saved on landing (route changes
        // drop the query string before sign-up).
        let fbclid = new URLSearchParams(window.location.search).get('fbclid');
        if (!fbclid) {
            try {
                fbclid = readStoredAttribution(window.localStorage).fbclid ?? null;
            } catch {
                fbclid = null;
            }
        }
        if (fbclid) fbc = `fb.1.${Date.now()}.${fbclid}`;
    }
    return { fbp: cookie('_fbp'), fbc };
}
