import { API_BASE_URL, API_ENDPOINTS } from '@/lib/api-config';
import { fetchWithCredentials } from '@/lib/utils';
import { loadRazorpay } from '@/lib/razorpayLoader';
import { pushP101DemoPurchase, pushP101GoogleAdsConversion, setGoogleAdsUserPhone } from '@/lib/googleAds';import { trackFunnelDemoPurchase } from '@/lib/metaPixel';

/**
 * UPI Autopay mandate checkout for the marketing funnel.
 *
 * A plain module rather than an extension of PayButton: that component is a
 * styled button with its own loading state and a one-time-order `handler`, and
 * threading a `mode` prop through it would fork ~280 lines for the sake of
 * sharing a script loader (which is now shared properly, via razorpayLoader).
 *
 * The design decision that makes this robust:
 *
 *   `handler` firing is a HINT, not a result.
 *
 * UPI mandate approval leaves the browser for PhonePe/GPay/Paytm. The handler
 * may never run (tab backgrounded or killed), and `modal.ondismiss` fires when
 * the intent hand-off closes the iframe — so dismissal is NOT failure. The only
 * reliable answer comes from polling our own status endpoint, which the webhook
 * populates. So every path here ends in 'awaiting_approval' and lets polling
 * decide.
 */

export type CheckoutState =
    | 'creating'
    | 'awaiting_approval'
    | 'verifying'
    | 'success'
    | 'failed'
    | 'dismissed';

export interface SubscriptionInit {
    keyId: string;
    subscriptionId: string;
    localSubscriptionId: string;
    upfrontAmountPaise: number;
    recurringAmountPaise: number;
    /** How often recurringAmountPaise is debited. Absent from older servers = monthly. */
    recurringInterval?: 'weekly' | 'monthly';
    mandateMaxPaise: number;
    currency: string;
    firstDebitOn: string | null;
    firstPeriodDays: number;
    prefill: { name: string; email: string; contact: string };
}

export interface SubscriptionStatus {
    state: 'created' | 'authenticated' | 'active' | 'pending' | 'halted' | 'paused' | 'cancelled' | 'completed' | 'expired';
    enrollmentId: string | null;
    upfrontCaptured: boolean;
    recurringAmountPaise: number;
    recurringInterval?: 'weekly' | 'monthly';
    firstDebitOn: string | null;
    failureReason: string | null;
    manualReview: boolean;
    paymentId: string | null;
    upfrontAmountPaise: number;
    /** Razorpay `sub_…` id: the ₹99 conversion's event id for Meta and Google. */
    razorpaySubscriptionId?: string | null;
}

/** Survives an iOS cold restore after the UPI hand-off. */
const RESUME_KEY = 'p101PendingSubscription';
const PAYMENT_KEY = 'p101PendingSubscriptionPayment';

export function rememberPendingSubscription(localId: string): void {
    try { sessionStorage.setItem(RESUME_KEY, localId); } catch { /* private mode */ }
}

export function readPendingSubscription(): string | null {
    try { return sessionStorage.getItem(RESUME_KEY); } catch { return null; }
}

export function clearPendingSubscription(): void {
    try { sessionStorage.removeItem(RESUME_KEY); } catch { /* ignore */ }
}

export function rememberPendingPaymentId(localId: string, paymentId: string): void {
    try { sessionStorage.setItem(`${PAYMENT_KEY}:${localId}`, paymentId); } catch { /* private mode */ }
}

export function readPendingPaymentId(localId: string): string | null {
    try { return sessionStorage.getItem(`${PAYMENT_KEY}:${localId}`); } catch { return null; }
}

export function clearPendingPaymentId(localId: string): void {
    try { sessionStorage.removeItem(`${PAYMENT_KEY}:${localId}`); } catch { /* ignore */ }
}

export async function createSubscription(input: {
    courseId: string;
    funnelSlug?: string;
    funnelId?: string;
    offerKey?: string;
    batchOptionId?: string;
    answers?: Record<string, unknown>;
    /**
     * `?d=` from a follow-up link. An identifier only — the server resolves the
     * percent and the deadline from the lead it was issued to, so passing it
     * here cannot change the price by itself.
     */
    discountToken?: string;
}): Promise<SubscriptionInit> {
    const res = await fetchWithCredentials(`${API_BASE_URL}${API_ENDPOINTS.subscriptions.create}`, {
        method: 'POST',
        body: JSON.stringify({
            course_id: input.courseId,
            funnel_slug: input.funnelSlug,
            funnel_id: input.funnelId,
            offer_key: input.offerKey,
            batch_option_id: input.batchOptionId,
            answers: input.answers,
            discount_token: input.discountToken,
        }),
    });

    const body = await res.json().catch(() => null);
    if (!res.ok) {
        const err = new Error(body?.message || 'Could not start the payment') as Error & { code?: string };
        err.code = body?.error?.[0]?.code;
        throw err;
    }
    return body.data as SubscriptionInit;
}

/**
 * Reports the ₹99 to Google Ads and Meta from the browser, then tells our
 * server it did so.
 *
 * Called from both the Razorpay success handler and the paying-screen poll;
 * whichever runs first sends, the other is deduped per tab (and again by
 * Google's transaction_id / Meta's eventID, both the `sub_…` id, which is also
 * the server CAPI copy's event id). Only ever called once the ₹99 is
 * confirmed: never on checkout open, a dismissed sheet, or a failed payment.
 *
 * The breadcrumb is the only way to tell "the tag never ran" apart from "the
 * ad platform dropped it". keepalive so it survives the tab being closed.
 */
export function reportDemoPurchase(opts: {
    localSubscriptionId: string;
    eventId: string;
    valueRupees: number;
    phone?: string | null;
    source: 'handler' | 'poll';
}): void {
    try {
        setGoogleAdsUserPhone(opts.phone);
        pushP101DemoPurchase(opts.valueRupees, 'INR', opts.eventId);
        const gtag = pushP101GoogleAdsConversion(opts.valueRupees, 'INR', opts.eventId);
        const fbq = trackFunnelDemoPurchase(opts.eventId, opts.valueRupees);
        if (!gtag && !fbq) return; // already reported in this tab, or no tags on the page

        void fetchWithCredentials(
            `${API_BASE_URL}${API_ENDPOINTS.subscriptions.tracked.replace(':localId', opts.localSubscriptionId)}`,
            { method: 'POST', keepalive: true, body: JSON.stringify({ source: opts.source, gtag, fbq }) },
        ).catch(() => { /* diagnostics only */ });
    } catch {
        // Tracking must never interrupt checkout.
    }
}

export async function fetchSubscriptionStatus(localId: string): Promise<SubscriptionStatus | null> {
    const res = await fetchWithCredentials(
        `${API_BASE_URL}${API_ENDPOINTS.subscriptions.status.replace(':localId', localId)}`,
    );
    if (!res.ok) return null;
    const body = await res.json().catch(() => null);
    return (body?.data as SubscriptionStatus) ?? null;
}

export async function cancelSubscription(localId: string, atCycleEnd = true) {
    const res = await fetchWithCredentials(
        `${API_BASE_URL}${API_ENDPOINTS.subscriptions.cancel.replace(':localId', localId)}`,
        { method: 'POST', body: JSON.stringify({ at_cycle_end: atCycleEnd }) },
    );
    const body = await res.json().catch(() => null);
    if (!res.ok) throw new Error(body?.message || 'Could not cancel the plan');
    return body?.data;
}

export async function fetchMySubscriptions() {
    const res = await fetchWithCredentials(`${API_BASE_URL}${API_ENDPOINTS.subscriptions.mine}`);
    if (!res.ok) return { subscriptions: [] };
    const body = await res.json().catch(() => null);
    return body?.data ?? { subscriptions: [] };
}

export async function openMandateCheckout(opts: {
    init: SubscriptionInit;
    description: string;
    themeColor?: string;
    onStateChange: (state: CheckoutState, detail?: Record<string, unknown>) => void;
}): Promise<void> {
    const { init, onStateChange } = opts;

    const ok = await loadRazorpay();
    if (!ok) {
        onStateChange('failed', { reason: 'Could not reach the payment provider. Check your connection.' });
        return;
    }

    rememberPendingSubscription(init.localSubscriptionId);

    const rzp = new window.Razorpay({
        key: init.keyId,
        // A mandate is opened by subscription_id. Passing an amount or an
        // order_id here would be wrong and is not accepted.
        subscription_id: init.subscriptionId,
        name: opts.description.slice(0, 60),
        description: opts.description,
        image: '/favicon.ico',
        prefill: init.prefill,
        theme: { color: opts.themeColor ?? '#C21B14' },
        /**
         * The documented way to put UPI first.
         *
         * PayButton's `options.checkout.method` block is not a real Razorpay
         * option and does nothing; `config.display` is the supported lever.
         * It matters here because the whole funnel copy is UPI-Autopay specific
         * ("approve it in your UPI app"), so a customer paying by card would be
         * following instructions that do not match their screen.
         */
        config: {
            display: {
                blocks: {
                    upi: { name: 'Pay via UPI Autopay', instruments: [{ method: 'upi' }] },
                },
                sequence: ['block.upi'],
                preferences: { show_default_blocks: true },
            },
        },
        handler: async (response: any) => {
            onStateChange('verifying');
            if (response?.razorpay_payment_id) {
                rememberPendingPaymentId(init.localSubscriptionId, response.razorpay_payment_id);
            }
            // A returning trial-payer re-subscribes with nothing upfront: not a
            // new ₹99 sale, so nothing to report.
            if (response?.razorpay_payment_id && init.upfrontAmountPaise > 0) {
                // Razorpay only calls this handler on success. Pushing here as well as
                // after polling means a visitor who closes the tab still counts. Keyed
                // on the subscription id — the same id the poll and the server's Meta
                // event use — so the per-id dedupe stops the second push and Meta
                // collapses the copies into one.
                reportDemoPurchase({
                    localSubscriptionId: init.localSubscriptionId,
                    eventId: init.subscriptionId || response.razorpay_payment_id,
                    valueRupees: init.upfrontAmountPaise / 100,
                    phone: init.prefill?.contact,
                    source: 'handler',
                });
            }
            try {
                // Advisory: the webhook is authoritative. Swallowed on purpose —
                // a failure here does not mean the mandate failed.
                await fetchWithCredentials(`${API_BASE_URL}${API_ENDPOINTS.subscriptions.verify}`, {
                    method: 'POST',
                    body: JSON.stringify({
                        razorpay_payment_id: response?.razorpay_payment_id,
                        razorpay_subscription_id: response?.razorpay_subscription_id,
                        razorpay_signature: response?.razorpay_signature,
                    }),
                });
            } catch {
                /* polling decides */
            }
            onStateChange('awaiting_approval', { localSubscriptionId: init.localSubscriptionId });
        },
        modal: {
            // Dismissal is not failure: closing the sheet is exactly what
            // happens when the UPI app takes over.
            ondismiss: () => onStateChange('dismissed', { localSubscriptionId: init.localSubscriptionId }),
        },
    });

    rzp.on('payment.failed', (event: any) => {
        onStateChange('failed', {
            // UPI decline reasons are actionable ("insufficient balance",
            // "mandate limit exceeded"), so they are shown verbatim.
            reason: event?.error?.description ?? 'The payment could not be completed.',
            localSubscriptionId: init.localSubscriptionId,
        });
    });

    rzp.open();
    onStateChange('awaiting_approval', { localSubscriptionId: init.localSubscriptionId });
}
