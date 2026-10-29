import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { clarityTag, loadClarity } from '@/lib/clarity';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useSelector } from 'react-redux';
import type { RootState } from '@/store/store';
import FunnelService from '@/services/FunnelService';
import { formatINR, interpolate } from '@/lib/funnelCopy';
import type { FunnelData } from '@/types/funnel';
import P101FunnelTemplate from '@/components/funnel/p101/P101FunnelTemplate';
import FunnelNotFound from './FunnelNotFound';
import { useAuth } from '@/contexts/AuthContext';
import { useFunnelRegistration } from './useFunnelRegistration';
import {
    clearPendingSubscription,
    clearPendingPaymentId,
    createSubscription,
    fetchSubscriptionStatus,
    openMandateCheckout,
    readPendingPaymentId,
    readPendingSubscription,
} from '@/services/subscriptionCheckout';
import { formatINR as toINR } from '@/lib/funnelCopy';
import { pushP101DemoPurchase, pushP101GoogleAdsConversion } from '@/lib/googleAds';

type Screen = 'quiz' | 'build' | 'plan' | 'thanks' | 'checkout' | 'paying' | 'verify';

/**
 * `?screen=` deep links, for QA and design review.
 *
 * Honoured in dev only. On a live funnel an indexed or forwarded
 * `?screen=thanks` would show a fake "payment received" page — complete with a
 * batch time and a WhatsApp link — to somebody who has paid nothing.
 */
const SCREEN_FROM_QUERY: Record<string, { screen: Screen; sticky?: boolean; exitOpen?: boolean }> = {
    quiz: { screen: 'quiz' },
    build: { screen: 'build' },
    plan: { screen: 'plan' },
    sticky: { screen: 'plan', sticky: true },
    exit: { screen: 'plan', exitOpen: true },
    checkout: { screen: 'checkout' },
    paying: { screen: 'paying' },
    thanks: { screen: 'thanks' },
    verify: { screen: 'verify' },
};

/**
 * Public container for a course's marketing funnel: `/f/:slug`.
 *
 * Owns everything that is NOT the page itself — fetching, the document title and
 * web font, theme-variable injection, the loading and not-found states — so the
 * template underneath stays a pure view with no network access of its own.
 *
 * No server route exists for `/f/:slug`: the SPA catch-all in the server's
 * static routes already serves index.html for it, which is the correct behaviour
 * here. Only the JSON API lives under /api.
 */
export interface FunnelPageProps {
    /**
     * Forces a starting screen regardless of environment, for the real routes
     * that deep-link into the funnel (currently /f/:slug/plan, the target of
     * the demo message's "Continue my plan" button). Distinct from the
     * dev-only ?screen= links, which stay dev-only.
     */
    initialScreen?: 'plan' | null;
}

export default function FunnelPage({ initialScreen: forcedScreen = null }: FunnelPageProps = {}) {
    const { slug = '' } = useParams<{ slug: string }>();
    const [searchParams] = useSearchParams();
    const { user, userRole, loading: authLoading } = useAuth();
    /**
     * The account's stored phone, for prefilling the verification field.
     *
     * Read from Redux, not from useAuth(): AuthContext's `user` is only
     * { id, email } — every setUser call site drops the phone — while the
     * Redux user carries it. checkout.tsx reads it the same way.
     */
    const accountPhone = useSelector((state: RootState) => (state.user as { user?: { phone?: string } })?.user?.phone) ?? null;
    /**
     * Whether auth has settled at least once.
     *
     * AuthContext's `loading` flips for EVERY auth operation, not just the
     * initial rehydration — including sending an OTP. Passing it straight
     * through made the template swap to a skeleton mid-request, unmounting the
     * OTP card and re-triggering its send-on-mount effect: an infinite send
     * loop that immediately hit the rate limiter. So the skeleton is only for
     * the first settle.
     */
    const [authSettled, setAuthSettled] = useState(false);
    useEffect(() => { if (!authLoading) setAuthSettled(true); }, [authLoading]);

    /**
     * Session replay, funnel pages only.
     *
     * Deliberately here and not in index.html: that file backs every route, so
     * a tag there would also record the admin and student portals, where other
     * people's phone numbers, addresses and payment history are on screen.
     */
    useEffect(() => {
        loadClarity();
        if (slug) clarityTag('funnel_slug', slug);
    }, [slug]);
    const { register, saveAddress, sendPhoneOtp, confirmPhoneOtp } = useFunnelRegistration(slug, undefined);
    const [data, setData] = useState<FunnelData | null>(null);
    const [state, setState] = useState<'loading' | 'ready' | 'notfound' | 'error'>('loading');
    // Guards against a double view-count bump from React's dev-mode double effect.
    const tracked = useRef<string | null>(null);
    /**
     * Whether the phone behind the current session has been proven by OTP.
     *
     * Held here rather than read from the profile because the funnel only needs
     * it for the current visit: a returning visitor who came through the OTP
     * gate is verified, and a brand-new registration is not.
     */
    const [verifiedPhone, setVerifiedPhone] = useState(false);
    /**
     * The mandate currently being authorised.
     *
     * Rehydrated from sessionStorage so an iOS cold restore after the UPI
     * hand-off resumes polling instead of dumping a customer who has just paid
     * back at the start of the quiz.
     */
    const [pendingSubscriptionId, setPendingSubscriptionId] = useState<string | null>(() => readPendingSubscription());
    /**
     * The visitor's saved quiz answers, for a deep link into the plan screen.
     *
     * `null` while unknown. The template is only mounted once this has settled
     * on such a link, because remounting it later with different answers would
     * reset the screen the visitor is on.
     */
    const [savedAnswers, setSavedAnswers] = useState<{
        answers: Record<string, string>;
        week: number | null;
        due_date: string | null;
    } | null>(null);
    const [answersSettled, setAnswersSettled] = useState(!forcedScreen);

    useEffect(() => {
        let cancelled = false;
        setState('loading');
        setData(null);

        FunnelService.getPublicFunnel(slug)
            .then((res) => {
                if (cancelled) return;
                if (res.success && res.data) {
                    setData(res.data);
                    setState('ready');
                    if (tracked.current !== slug) {
                        tracked.current = slug;
                        FunnelService.trackEvent(slug, 'view');
                    }
                } else {
                    setState(res.status === 404 ? 'notfound' : 'error');
                }
            })
            .catch(() => {
                if (!cancelled) setState('error');
            });

        return () => { cancelled = true; };
    }, [slug]);

    // Saved answers, only on a deep link and only once authenticated — the
    // endpoint needs a session, and the quiz path already has the answers in
    // component state.
    useEffect(() => {
        if (!forcedScreen || !slug) return;
        // Wait for auth to finish rehydrating. On a fresh page load — which is
        // every arrival from the WhatsApp button — `user` is briefly null, and
        // deciding on that would skip the fetch and render the DEFAULT plan.
        if (!authSettled) return;
        if (!user || userRole !== 'student') {
            // Genuinely not signed in: the template's own auth gate handles it,
            // and there is nothing to rehydrate until it does.
            setAnswersSettled(true);
            return;
        }
        let cancelled = false;
        FunnelService.getMyAnswers(slug)
            .then((res) => {
                if (cancelled) return;
                if (res.success && res.data) setSavedAnswers(res.data);
            })
            .finally(() => { if (!cancelled) setAnswersSettled(true); });
        return () => { cancelled = true; };
    }, [forcedScreen, slug, user, userRole, authSettled]);

    // Title and web font, scoped to this page so the rest of the app is unaffected.
    useEffect(() => {
        if (!data) return;
        const previousTitle = document.title;

        const vars = {
            first_amount: formatINR(data.offer.first_period_amount),
            recurring_amount: formatINR(data.offer.recurring_amount),
        };
        document.title = interpolate(data.branding.page_title, vars) || data.branding.org_name;

        const font = data.branding.font_family;
        const added: HTMLLinkElement[] = [];
        if (font) {
            const preconnect = document.createElement('link');
            preconnect.rel = 'preconnect';
            preconnect.href = 'https://fonts.gstatic.com';
            preconnect.crossOrigin = 'anonymous';
            const sheet = document.createElement('link');
            sheet.rel = 'stylesheet';
            // display=swap: the brief assumes a mid-range Android on 4G, where a
            // blocking font is a blank page.
            sheet.href = `https://fonts.googleapis.com/css2?family=${encodeURIComponent(font)}:wght@400;500;600;700;800&display=swap`;
            added.push(preconnect, sheet);
            added.forEach((el) => document.head.appendChild(el));
        }

        return () => {
            document.title = previousTitle;
            added.forEach((el) => el.parentNode?.removeChild(el));
        };
    }, [data]);

    /**
     * Theme overrides as inline CSS custom properties.
     *
     * React passes unknown `--*` keys straight through, and inline custom
     * properties on an ancestor are inherited, so this needs no CSS change and no
     * injection machinery. Anything the funnel does not override falls through to
     * the stylesheet's defaults.
     */
    const themeStyle = useMemo(() => {
        const vars = data?.theme?.vars ?? {};
        return Object.keys(vars).length ? (vars as React.CSSProperties) : undefined;
    }, [data]);

    const deepLink = useMemo(() => {
        if (!import.meta.env.DEV) return null;
        return SCREEN_FROM_QUERY[searchParams.get('screen') ?? ''] ?? null;
    }, [searchParams]);

    const deepLinkStep = useMemo(() => {
        if (!deepLink || deepLink.screen !== 'quiz') return null;
        const step = Number(searchParams.get('step') ?? '1') - 1;
        return Number.isFinite(step) && step >= 0 ? step : 0;
    }, [deepLink, searchParams]);

    // A funnel visitor must be a student: the app's student areas reject any
    // other role outright.
    const isAuthenticated = !!user && userRole === 'student';
    // Registration deliberately does NOT mark the phone verified — see the
    // server's funnelRegister service. Passing an OTP is what proves it, and
    // that is required before the money step.
    const isPhoneVerified = isAuthenticated && verifiedPhone;

    const handleLeadCapture = useCallback(async (payload: {
        name: string;
        phone: string;
        country_code: string;
        answers: Record<string, string | number>;
    }) => {
        const result = await register(payload);
        if (result.existingAccount) {
            return { existingAccount: true, alreadyEnrolled: result.alreadyEnrolled, courseId: result.courseId };
        }
        // A brand-new number is now logged in, and its phone is still unproven.
        setVerifiedPhone(false);
        return { requiresOtp: false };
    }, [register]);

    const navigate = useNavigate();
    const handleExistingAccountLogin = useCallback(({ phone, courseId, alreadyEnrolled }: {
        phone: string; courseId: string | null; alreadyEnrolled: boolean;
    }) => {
        const destination = alreadyEnrolled ? '/student/dashboard' : courseId ? `/course/${courseId}` : '/courses';
        // Phone travels in router state, not the URL, so it never lands in history or analytics.
        navigate(`/auth/login?returnTo=${encodeURIComponent(destination)}`, { state: { otpPhone: `+${phone}` } });
    }, [navigate]);

    const handleSaveAddress = useCallback(async (patch: { line: string; city: string; pincode: string }) => {
        await saveAddress(patch);
    }, [saveAddress]);

    // Post-purchase WhatsApp verification. Both reject with the server's own
    // message so the template can show the real reason ("already used by
    // another account", "too many incorrect codes") rather than a generic one.
    const handleRequestDemo = useCallback(async () => {
        if (!data) return;
        const res = await FunnelService.requestDemo(data.slug);
        // Rejects with the server's message so the popup can show the real
        // reason ("No demo class is set up for this course yet").
        if (!res.success) throw new Error(res.message);
    }, [data]);

    const handleSendPhoneOtp = useCallback(async (phone: string, countryCode: string) => {
        // Dial-code qualified, matching the shape registration stores.
        await sendPhoneOtp(`${countryCode}${phone}`, countryCode);
    }, [sendPhoneOtp]);

    const handleConfirmPhoneOtp = useCallback(async (otp: string) => {
        await confirmPhoneOtp(otp);
        setVerifiedPhone(true);
    }, [confirmPhoneOtp]);

    const handleCheckout = useCallback(async (payload: {
        courseId: string;
        name: string;
        phone: string;
        country_code: string;
        batchOptionId: string;
        batchId: string | null;
        answers: Record<string, string | number>;
    }) => {
        if (!data) return;
        try {
            const init = await createSubscription({
                courseId: payload.courseId || data.course_id,
                funnelSlug: data.slug,
                funnelId: data.funnel_id,
                batchOptionId: payload.batchOptionId,
                answers: payload.answers,
                // Offer id from a follow-up message (?d=...). Without this the
                // link still loads the page but is charged at full price, which
                // would make the "10% off" in the message untrue.
                discountToken: searchParams.get('d') ?? undefined,
            });
            setPendingSubscriptionId(init.localSubscriptionId);

            const first = toINR(init.upfrontAmountPaise);
            const monthly = toINR(init.recurringAmountPaise);

            await openMandateCheckout({
                init,
                description: `${first} first week, then ${monthly}/month`,
                // Matches the funnel's own primary colour so the sheet does not
                // look like a different product.
                themeColor: data.theme?.vars?.['--p101-primary'] ?? '#C21B14',
                onStateChange: () => { /* the paying screen polls for truth */ },
            });
        } catch (error: any) {
            // A refusal to sell (no monthly price configured) must not look like
            // a payment failure.
            console.error('[funnel] mandate checkout failed', error);
        }
        // searchParams is read inside for the `?d=` offer id; without it here the
        // callback closes over a stale value and the discount silently vanishes.
    }, [data, searchParams]);

    const handlePollStatus = useCallback(async () => {
        const localId = pendingSubscriptionId ?? readPendingSubscription();
        if (!localId) return null;
        const status = await fetchSubscriptionStatus(localId);
        if (status && (status.state === 'authenticated' || status.state === 'active')) {
            const transactionId = status.paymentId ?? readPendingPaymentId(localId);
            if (transactionId) {
                pushP101DemoPurchase(
                    status.upfrontAmountPaise / 100,
                    'INR',
                    transactionId,
                );
                pushP101GoogleAdsConversion(
                    status.upfrontAmountPaise / 100,
                    'INR',
                    transactionId,
                );
            }
            clearPendingPaymentId(localId);
            clearPendingSubscription();
        }
        return status;
    }, [pendingSubscriptionId]);

    if (state === 'loading' || !answersSettled) {
        // Painted in the brand's background colour rather than white: on a slow
        // connection this is the first thing a visitor from an ad sees.
        return <div style={{ minHeight: '100vh', background: '#EFE8DE' }} aria-busy="true" />;
    }

    if (state === 'notfound' || state === 'error' || !data) {
        return <FunnelNotFound whatsappNumber={data?.branding?.whatsapp_number} />;
    }

    return (
        <div style={themeStyle}>
            <P101FunnelTemplate
                /**
                 * Remounts once saved answers arrive.
                 *
                 * The template seeds its state in a useState initialiser, which
                 * runs once. On a deep link opened while LOGGED OUT the answers
                 * can only be fetched after the OTP gate is passed — by which
                 * time the template is already mounted with defaults, and would
                 * otherwise show a stranger's-looking plan (week 24, no
                 * concern) to someone who just signed in. Only ever varies on
                 * the deep-link path: savedAnswers stays null elsewhere, so a
                 * visitor doing the quiz is never remounted mid-flow.
                 */
                key={savedAnswers ? 'rehydrated' : 'initial'}
                data={data}
                initialScreen={forcedScreen ?? deepLink?.screen ?? null}
                initialAnswers={savedAnswers?.answers ?? null}
                initialWeek={savedAnswers?.week ?? null}
                initialDueDate={savedAnswers?.due_date ?? null}
                onRequestDemo={handleRequestDemo}
                initialStep={deepLinkStep}
                initialSticky={!!deepLink?.sticky}
                initialExitOpen={!!deepLink?.exitOpen}
                isAuthenticated={isAuthenticated}
                isPhoneVerified={isPhoneVerified}
                authLoading={authLoading && !authSettled}
                onLeadCapture={handleLeadCapture}
                onExistingAccountLogin={handleExistingAccountLogin}
                onSaveAddress={handleSaveAddress}
                onPhoneVerified={() => setVerifiedPhone(true)}
                accountPhone={accountPhone}
                onSendPhoneOtp={handleSendPhoneOtp}
                onConfirmPhoneOtp={handleConfirmPhoneOtp}
                onCheckout={handleCheckout}
                onPollStatus={handlePollStatus}
            />
        </div>
    );
}
