import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { clarityTag, loadClarity } from '@/lib/clarity';
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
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
    reportDemoPurchase,
} from '@/services/subscriptionCheckout';

/**
 * Bumps the funnel's start/checkout counter once per tab. These counters sat at
 * 0 on every funnel because only 'view' was ever sent.
 */
const trackFunnelStepOnce = (slug: string, event: 'start' | 'checkout') => {
    const key = `p101FunnelEvent:${slug}:${event}`;
    try {
        if (sessionStorage.getItem(key)) return;
        sessionStorage.setItem(key, '1');
    } catch {
        // Private mode: count anyway; an occasional double is better than none.
    }
    FunnelService.trackEvent(slug, event);
};
import { formatINR as toINR, perPeriod } from '@/lib/funnelCopy';
import { coldEntry, parseFunnelPath, pathFor, type FunnelLocation } from '@/lib/funnelRoutes';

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
 * This tab has seen the ₹99 go through for this funnel. Per tab on purpose
 * (sessionStorage), like the pending-mandate key it follows: it only has to
 * outlive the reloads of one purchase visit. See coldEntry.
 */
const paidKey = (slug: string) => `p101FunnelPaid:${slug}`;
function readPaidThisSession(slug: string): boolean {
    try { return sessionStorage.getItem(paidKey(slug)) === '1'; } catch { return false; }
}
function rememberPaidThisSession(slug: string): void {
    try { sessionStorage.setItem(paidKey(slug), '1'); } catch { /* private mode */ }
}

/**
 * The batch and language she paid for, kept for a payment page that reopens
 * cold after the UPI app — the thank-you screen names her batch.
 */
type Selection = { batchOptionId: string; languageOptionId: string | null };
const selectionKey = (slug: string) => `p101FunnelSelection:${slug}`;
function readSelection(slug: string): Selection | null {
    try {
        const parsed = JSON.parse(sessionStorage.getItem(selectionKey(slug)) ?? 'null');
        return parsed && typeof parsed.batchOptionId === 'string' ? parsed : null;
    } catch { return null; }
}
function rememberSelection(slug: string, selection: Selection): void {
    try { sessionStorage.setItem(selectionKey(slug), JSON.stringify(selection)); } catch { /* private mode */ }
}

/**
 * Public container for a course's marketing funnel: `/f/:slug/*`.
 *
 * Every screen has its own path (`/q/2`, `/plan`, `/checkout`, ... — see
 * lib/funnelRoutes), but this stays ONE mounted page: the answers, name and
 * phone live in the template's memory, and a page per screen would drop them
 * at every step. The template moves the URL as it changes screen, and the
 * browser's back/forward come back in as requests it may refuse.
  *
 * Owns everything that is NOT the page itself — fetching, the document title and
 * web font, theme-variable injection, the loading and not-found states — so the
 * template underneath stays a pure view with no network access of its own.
 *
 * No server route exists for `/f/:slug`: the SPA catch-all in the server's
 * static routes already serves index.html for it, which is the correct behaviour
 * here. Only the JSON API lives under /api.
 */
export default function FunnelPage() {
    const { slug = '', '*': subPath = '' } = useParams<{ slug: string; '*': string }>();
    const [searchParams] = useSearchParams();
    const location = useLocation();
    /**
     * The screen a fresh load opens on, decided once from the path it arrived
     * at. Fixed for the life of the page so later URL changes never re-run the
     * saved-answers fetch below. `/f/:slug/plan` — the demo message's
     * "Continue my plan" button — still opens the plan.
     */
    const [entry] = useState<FunnelLocation>(() => coldEntry(parseFunnelPath(subPath), {
        hasPendingSubscription: !!readPendingSubscription(),
        paidThisSession: readPaidThisSession(slug),
    }));
    const forcedScreen = entry.screen === 'quiz' ? null : entry.screen;
    const [entrySelection] = useState(() => (
        ['paying', 'thanks', 'verify'].includes(entry.screen) ? readSelection(slug) : null
    ));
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

    // ---------------------------------------------------------------------
    // URL <-> screen. The template reports every screen change and the URL
    // follows; a path change it did not report is the browser's back/forward,
    // handed back to it as a request.
    // ---------------------------------------------------------------------
    const funnelPath = (rest: string) => `/f/${slug}${rest ? `/${rest}` : ''}${location.search}`;
    const currentRest = subPath.replace(/^\/+|\/+$/g, '');
    const initialRest = useMemo(
        () => pathFor(deepLink?.screen ?? entry.screen, deepLinkStep ?? entry.step),
        // Decided once, like `entry`.
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [],
    );
    const reportedRest = useRef(initialRest);
    const [historyRequest, setHistoryRequest] = useState<(FunnelLocation & { id: number }) | null>(null);

    // A mid-quiz or payment path on a fresh load opens somewhere else (see
    // coldEntry); make the address bar say where she actually is.
    useEffect(() => {
        if (currentRest !== initialRest) navigate(funnelPath(initialRest), { replace: true });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const handleScreenChange = useCallback((next: FunnelLocation, mode: 'push' | 'replace') => {
        // Past the first question = she started the quiz.
        if (slug && next.screen === 'quiz' && next.step >= 1) trackFunnelStepOnce(slug, 'start');
        const rest = pathFor(next.screen, next.step);
        reportedRest.current = rest;
        navigate(funnelPath(rest), { replace: mode === 'replace' });
        // funnelPath reads location.search so gclid, utm_* and the ?d= offer id
        // ride along on every step; a stale copy would drop a discount.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [navigate, slug, location.search]);

    useEffect(() => {
        if (currentRest === reportedRest.current) return;
        const parsed = parseFunnelPath(currentRest);
        if (!parsed) {
            navigate(funnelPath(reportedRest.current), { replace: true });
            return;
        }
        reportedRest.current = currentRest;
        setHistoryRequest({ ...parsed, id: Date.now() });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [currentRest]);

    /**
     * One Meta PageView per screen, so drop-off shows up per step.
     *
     * index.html already fires the one for the first load. Settled for a
     * moment before firing, so a back step the template refuses (and snaps
     * straight back) is not counted as two visits.
     */
    const trackedRest = useRef(initialRest);
    useEffect(() => {
        if (currentRest === trackedRest.current) return;
        const timer = setTimeout(() => {
            trackedRest.current = currentRest;
            const parsed = parseFunnelPath(currentRest);
            (window as unknown as { fbq?: (...args: unknown[]) => void }).fbq?.('track', 'PageView');
            if (parsed) clarityTag('funnel_screen', parsed.screen);
        }, 300);
        return () => clearTimeout(timer);
    }, [currentRest]);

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
        languageOptionId?: string | null;
    }) => {
        if (!data) return;
        rememberSelection(slug, {
            batchOptionId: payload.batchOptionId,
            languageOptionId: payload.languageOptionId ?? null,
        });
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
            trackFunnelStepOnce(data.slug, 'checkout');

            const first = toINR(init.upfrontAmountPaise);
            const recurring = toINR(init.recurringAmountPaise);
            // The server's interval for THIS mandate, falling back to the
            // page's offer, so the sheet never says "/month" on a weekly plan.
            const interval = init.recurringInterval ?? data.offer.recurring_interval;

            await openMandateCheckout({
                init,
                description: interval === 'weekly'
                    ? `${first} today for week 1, then ${recurring} every week until cancelled`
                    : `${first} first week, then ${recurring}${perPeriod(interval)}`,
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
    }, [data, searchParams, slug]);

    const handlePollStatus = useCallback(async () => {
        const localId = pendingSubscriptionId ?? readPendingSubscription();
        if (!localId) return null;
        const status = await fetchSubscriptionStatus(localId);
        if (status && (status.state === 'authenticated' || status.state === 'active')) {
            // The subscription id is the ₹99's event id everywhere (Razorpay
            // handler, this poll, the server's Meta event), so the copies
            // collapse into one. The payment id is only a fallback for a
            // server that does not return it yet.
            const transactionId = status.razorpaySubscriptionId
                ?? status.paymentId ?? readPendingPaymentId(localId);
            if (transactionId && status.upfrontAmountPaise > 0) {
                reportDemoPurchase({
                    localSubscriptionId: localId,
                    eventId: transactionId,
                    valueRupees: status.upfrontAmountPaise / 100,
                    // After a cold return from the UPI app the sign-up's phone is
                    // gone from this page; the account's phone serves instead.
                    phone: accountPhone,
                    source: 'poll',
                });
            }
            clearPendingPaymentId(localId);
            clearPendingSubscription();
            rememberPaidThisSession(slug);
        }
        return status;
    }, [pendingSubscriptionId, slug, accountPhone]);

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
                initialScreen={deepLink?.screen ?? forcedScreen}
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
                onScreenChange={handleScreenChange}
                historyRequest={historyRequest}
                initialSelection={entrySelection}
            />
        </div>
    );
}
