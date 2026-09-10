/**
 * Loads the Razorpay Checkout script, once.
 *
 * Extracted from PayButton so the funnel's subscription opener can share it
 * without dragging in a button component's loading state and styling.
 */

const CHECKOUT_SRC = 'https://checkout.razorpay.com/v1/checkout.js';

// `window.Razorpay` is already declared in src/types/razorpay.d.ts; redeclaring
// it here with different modifiers is a type error.

let inflight: Promise<boolean> | null = null;

export function loadRazorpay(): Promise<boolean> {
    if (typeof window === 'undefined') return Promise.resolve(false);
    if (window.Razorpay) return Promise.resolve(true);
    // De-duplicated: two components mounting at once must not inject two tags.
    if (inflight) return inflight;

    inflight = new Promise<boolean>((resolve) => {
        const existing = document.querySelector<HTMLScriptElement>(`script[src="${CHECKOUT_SRC}"]`);
        if (existing) {
            existing.addEventListener('load', () => resolve(true), { once: true });
            existing.addEventListener('error', () => resolve(false), { once: true });
            // Already finished loading before we attached the listeners.
            if (window.Razorpay) resolve(true);
            return;
        }

        const script = document.createElement('script');
        script.src = CHECKOUT_SRC;
        script.async = true;
        script.onload = () => resolve(true);
        script.onerror = () => resolve(false);
        document.body.appendChild(script);
    }).finally(() => {
        // Allow a retry if it failed; a successful load short-circuits above.
        if (!window.Razorpay) inflight = null;
    }) as Promise<boolean>;

    return inflight;
}
