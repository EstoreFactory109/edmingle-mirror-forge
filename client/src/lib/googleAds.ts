import {
    captureAttribution,
    readStoredAttribution,
    resolveGclid,
    type LandingAttribution,
} from '@/lib/landingAttribution';

/*
 * The ₹99 purchase is reported to Google Ads DIRECTLY from here with gtag
 * (pushP101GoogleAdsConversion), and also announced on the dataLayer as
 * `p101_demo_purchase`. Do NOT add a Google Ads or Meta tag in GTM-NT3Q632
 * triggered by `p101_demo_purchase`: every sale would then count twice.
 */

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
/** @returns true when gtag was called just now (false: no gtag, or already sent in this tab). */
export function pushP101GoogleAdsConversion(value: number, currency: string, transactionId: string): boolean {
    if (!transactionId || alreadySent(SENT_CONVERSIONS_KEY, transactionId)) return false;
    if (typeof window.gtag !== 'function') return false;

    window.gtag('event', 'conversion', {
        send_to: 'AW-11500261787/YiKACOmZ_owdEJuj4Osq',
        value,
        currency,
        transaction_id: transactionId,
    });

    markSent(SENT_CONVERSIONS_KEY, transactionId);
    return true;
}

const safeLocalStorage = (): Storage | null => {
    try {
        return window.localStorage;
    } catch {
        return null;
    }
};

const safeCookie = (): string => {
    try {
        return document.cookie;
    } catch {
        return '';
    }
};

/**
 * Remembers the ad click ids and UTMs from the landing URL. Client-side
 * redirects and route changes drop the query string, so without this they are
 * gone by the time the visitor signs up or pays. Called once from main.tsx.
 */
export function captureGclid(): void {
    try {
        captureAttribution(window.location.search, safeLocalStorage());
    } catch {
        // Tracking must never break the page.
    }
}

/** Everything captured on landing (click ids + UTMs). */
export function readLandingAttribution(): LandingAttribution {
    return readStoredAttribution(safeLocalStorage());
}

/**
 * The ad click id for the server to store with the lead: from a landing URL,
 * else from the `_gcl_aw` cookie the www site's conversion linker shares on
 * .pregnancy101.in.
 */
export function readGclid(): string {
    return resolveGclid(readLandingAttribution(), safeCookie());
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
