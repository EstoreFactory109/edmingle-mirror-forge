import { useCallback, useState } from 'react';
import { API_BASE_URL, API_ENDPOINTS } from '@/lib/api-config';
import { fetchWithCredentials } from '@/lib/utils';
import { useAuth } from '@/contexts/AuthContext';
import { readGclid, readLandingAttribution, setGoogleAdsUserPhone } from '@/lib/googleAds';
import { readMetaCookies, trackFunnelLead } from '@/lib/metaPixel';

/**
 * The funnel's identity round trips.
 *
 * Registration is deliberately NOT routed through AuthContext.signUp: that path
 * requires an email and password, posts to create-student, and navigates on
 * success. The funnel has a name and a phone number, and must stay on the page.
 */

export interface FunnelRegisterResult {
    requiresOtp: boolean;
    /** The number already has an account: she must log in to the app and buy there. */
    existingAccount?: boolean;
    /** That account already owns this funnel's course. */
    alreadyEnrolled?: boolean;
    courseId?: string | null;
    phone?: string;
    userId?: string;
    leadId?: string | null;
}

export interface AddressPatch {
    line: string;
    city: string;
    pincode: string;
}

export function useFunnelRegistration(funnelSlug: string, funnelId?: string) {
    const { applySession } = useAuth();
    const [error, setError] = useState<string | null>(null);
    const [submitting, setSubmitting] = useState(false);

    /**
     * Registers the visitor and, for a number we have never seen, logs her in.
     *
     * Rejects on failure so the template can put her back on the contact step
     * with a message rather than leaving her watching an animation forever.
     */
    const register = useCallback(async (payload: {
        name: string;
        /** National digits only. */
        phone: string;
        /** Dial code with no "+", e.g. "91". */
        country_code: string;
        answers: Record<string, string | number>;
    }): Promise<FunnelRegisterResult> => {
        setSubmitting(true);
        setError(null);
        try {
            // From the LANDING url, saved by captureGclid in main.tsx, not this
            // page's: any redirect, login hop or later revisit in between drops
            // the query string, and with it the ad attribution.
            const landing = readLandingAttribution();
            const utm = {
                source: landing.utm_source ?? '',
                medium: landing.utm_medium ?? '',
                campaign: landing.utm_campaign ?? '',
                content: landing.utm_content ?? '',
                term: landing.utm_term ?? '',
            };

            const res = await fetch(`${API_BASE_URL}${API_ENDPOINTS.student.funnelRegister}`, {
                method: 'POST',
                credentials: 'include',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    name: payload.name,
                    // Sent dial-code-qualified, digits only — this is the exact
                    // shape normalizeMobile and findByPhone expect and store,
                    // so a returning visit resolves to the same account
                    // regardless of country.
                    phone: `${payload.country_code}${payload.phone}`,
                    country_code: payload.country_code,
                    funnel_slug: funnelSlug,
                    funnel_id: funnelId ?? null,
                    answers: payload.answers,
                    utm,
                    referrer: document.referrer || '',
                    // Matched against the ad click when the server reports
                    // the sign-up, the ₹99 and the first month to Meta/Google.
                    attribution: {
                        gclid: readGclid(),
                        fbclid: landing.fbclid ?? '',
                        ...readMetaCookies(),
                    },
                }),
            });

            const body = await res.json().catch(() => null);
            if (!res.ok) {
                const message = body?.message || 'We could not save your details. Please try again.';
                setError(message);
                throw new Error(message);
            }

            const data = body?.data ?? {};

            // A phone was captured either way, so it is a sign-up for the ads;
            // the lead id is the event id the server's copy uses too.
            trackFunnelLead(data.leadId);
            setGoogleAdsUserPhone(`${payload.country_code}${payload.phone}`);

            if (data.existingAccount) {
                return {
                    requiresOtp: false,
                    existingAccount: true,
                    alreadyEnrolled: !!data.alreadyEnrolled,
                    courseId: data.courseId ?? null,
                    leadId: data.leadId ?? null,
                };
            }

            // Session only, no navigation — the visitor stays in the funnel.
            applySession(body);

            // Satisfies StudentLayout's mandatory-info gate so a funnel user is
            // never bounced to that form later: the quiz already collected (or
            // derived) everything it checks for.
            try {
                localStorage.setItem('mandatoryInfo', JSON.stringify({
                    userId: data.userId,
                    pregnancyStage: 'Pregnant',
                    completedAt: new Date().toISOString(),
                    source: 'funnel',
                }));
            } catch {
                // Private mode can refuse storage; the gate then simply asks again.
            }

            return { requiresOtp: false, userId: data.userId, leadId: data.leadId ?? null };
        } finally {
            setSubmitting(false);
        }
    }, [applySession, funnelSlug, funnelId]);

    /**
     * Saves the courier address from the thank-you screen.
     *
     * This matters more than it looks: the order rows promise a couriered
     * printed guide, so before this existed we took the money and discarded the
     * address.
     */
    const saveAddress = useCallback(async (patch: AddressPatch & { email?: string }) => {
        setError(null);
        const res = await fetchWithCredentials(`${API_BASE_URL}${API_ENDPOINTS.student.funnelProfile}`, {
            method: 'POST',
            body: JSON.stringify({
                address: patch.line,
                city: patch.city,
                pincode: patch.pincode,
                ...(patch.email ? { email: patch.email } : {}),
            }),
        });
        const body = await res.json().catch(() => null);
        if (!res.ok) {
            const message = body?.message || 'We could not save your address. Please try again.';
            setError(message);
            throw new Error(message);
        }
        // Replacing a placeholder email re-mints the token, so the stored copy
        // has to be refreshed or subsequent calls use a token keyed on the old
        // address.
        if (body?.data?.accessToken) {
            try {
                const stored = JSON.parse(localStorage.getItem('user') || '{}');
                stored.accessToken = body.data.accessToken;
                if (body.data.email) stored.email = body.data.email;
                localStorage.setItem('user', JSON.stringify(stored));
                localStorage.setItem('authToken', body.data.accessToken);
            } catch {
                // Nothing safe to do here; the cookie was refreshed regardless.
            }
        }
        return body?.data;
    }, []);

    /**
     * Sends a WhatsApp code to the number the customer wants to be reached on,
     * post-purchase. May be a DIFFERENT number than they registered with —
     * correcting a typo here is the point, since the product is delivered over
     * WhatsApp.
     *
     * Rejects with the server's own message so the caller can show the real
     * reason (number already taken, rate limited) rather than a generic one.
     */
    const sendPhoneOtp = useCallback(async (phone: string, countryCode: string) => {
        const res = await fetchWithCredentials(`${API_BASE_URL}${API_ENDPOINTS.student.funnelPhoneOtp}`, {
            method: 'POST',
            body: JSON.stringify({ phone, country_code: countryCode }),
        });
        const body = await res.json().catch(() => null);
        if (!res.ok) throw new Error(body?.message || 'We could not send the code. Please try again.');
        return body?.data;
    }, []);

    const confirmPhoneOtp = useCallback(async (otp: string) => {
        const res = await fetchWithCredentials(`${API_BASE_URL}${API_ENDPOINTS.student.funnelPhoneVerify}`, {
            method: 'POST',
            body: JSON.stringify({ otp }),
        });
        const body = await res.json().catch(() => null);
        if (!res.ok) throw new Error(body?.message || 'That code was not right.');
        return body?.data;
    }, []);

    return { register, saveAddress, sendPhoneOtp, confirmPhoneOtp, error, setError, submitting };
}
