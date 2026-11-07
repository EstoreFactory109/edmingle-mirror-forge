/**
 * URL <-> screen rules for the marketing funnel (`/f/:slug/...`).
 *
 * The funnel is still ONE mounted page that owns its state (answers, name,
 * phone live in memory). The URL only mirrors the screen she is on, so each
 * step has its own path for analytics and the phone's back button works. These
 * rules decide what a URL is allowed to show, because the in-memory state behind
 * a screen is gone on a fresh load and a history step can land on a screen that
 * no longer makes sense (the checkout after paying, the quiz after registering).
 *
 * Path words are deliberately neutral: Meta strips or restricts health terms in
 * URLs it receives, so no "pregnancy" or "prenatal" here.
 */

export type FunnelScreen = 'quiz' | 'build' | 'language' | 'plan' | 'thanks' | 'checkout' | 'paying' | 'verify';

export interface FunnelLocation {
    screen: FunnelScreen;
    /** Zero-based quiz question index; always 0 off the quiz. */
    step: number;
}

const SEGMENT: Record<Exclude<FunnelScreen, 'quiz'>, string> = {
    build: 'building',
    language: 'language',
    plan: 'plan',
    checkout: 'checkout',
    paying: 'paying',
    thanks: 'thanks',
    verify: 'verify',
};

const SCREEN_FOR_SEGMENT: Record<string, FunnelScreen> = Object.fromEntries(
    Object.entries(SEGMENT).map(([screen, segment]) => [segment, screen as FunnelScreen]),
);

/** The part after `/f/:slug`, without a leading slash. '' is the first question. */
export function pathFor(screen: FunnelScreen, step = 0): string {
    if (screen === 'quiz') return step > 0 ? `q/${step + 1}` : '';
    return SEGMENT[screen];
}

/** `null` for a path that is not a funnel screen. */
export function parseFunnelPath(rest: string | undefined | null): FunnelLocation | null {
    const clean = (rest ?? '').replace(/^\/+|\/+$/g, '');
    if (clean === '') return { screen: 'quiz', step: 0 };

    const question = /^q\/(\d{1,3})$/.exec(clean);
    if (question) {
        const n = Number(question[1]);
        return n >= 1 ? { screen: 'quiz', step: n - 1 } : null;
    }

    const screen = SCREEN_FOR_SEGMENT[clean];
    return screen ? { screen, step: 0 } : null;
}

/**
 * Where a fresh page load lands.
 *
 * Nothing typed earlier survives a reload, so mid-quiz paths start the quiz
 * over, and checkout falls back to the plan whose choices it needs. The plan is
 * safe to open cold: it sits behind the funnel's own OTP card and rehydrates the
 * saved answers. A payment screen is only resumed when this browser has a
 * mandate in flight — the UPI app hand-off often comes back as a cold load — and
 * the poll then promotes her to thanks. A bare `/thanks` never shows "payment
 * received" to someone who paid nothing.
 *
 * Once this tab has seen the payment go through, every path opens the
 * thank-you screens instead. After a cold return from the UPI app the plan and
 * checkout entries in her history belong to the earlier page load, so the back
 * button reloads them fresh — and must not offer a second ₹99 checkout.
 */
export function coldEntry(
    parsed: FunnelLocation | null,
    ctx: { hasPendingSubscription: boolean; paidThisSession?: boolean },
): FunnelLocation {
    if (ctx.paidThisSession) return { screen: parsed?.screen === 'verify' ? 'verify' : 'thanks', step: 0 };
    switch (parsed?.screen) {
        case 'plan':
        case 'checkout':
            return { screen: 'plan', step: 0 };
        case 'paying':
        case 'thanks':
        case 'verify':
            return { screen: ctx.hasPendingSubscription ? 'paying' : 'plan', step: 0 };
        default:
            return { screen: 'quiz', step: 0 };
    }
}

export interface HistoryContext {
    /** Her details were captured this visit (or she arrived signed in). */
    registered: boolean;
    /** The ₹99 mandate has been authorised. */
    paid: boolean;
    /** The paying screen is still waiting on the UPI app. */
    payInFlight: boolean;
}

/**
 * Whether a back/forward step may move the funnel from `from` to `to`.
 *
 * Refused steps snap the URL back to the screen she is on.
 * - The quiz after registering would re-submit the contact step for a number
 *   that now has an account, which sends her to the app's login page.
 * - The build animation and the paying spinner are transient: re-entering them
 *   from history would replay an animation or a wait with nothing behind it.
 * - Nothing before thanks once paid (a second checkout), and nothing from thanks
 *   on before it.
 * - Leaving the paying screen mid-approval would stop the poll that finds out
 *   whether the money went through. Leaving the build animation is refused for
 *   the same kind of reason: its timers move her on to the plan regardless, and
 *   registration is in flight behind it.
 */
export function canEnterFromHistory(from: FunnelScreen, to: FunnelLocation, ctx: HistoryContext): boolean {
    if (from === 'build') return false;
    if (from === 'paying' && ctx.payInFlight) return false;
    switch (to.screen) {
        case 'quiz':
            return !ctx.registered && !ctx.paid;
        case 'build':
        case 'paying':
            return false;
        case 'language':
        case 'plan':
        case 'checkout':
            return !ctx.paid;
        case 'thanks':
        case 'verify':
            return ctx.paid;
    }
}

/**
 * Leaving a transient screen replaces its history entry, so the back button
 * never lands on the build animation or the paying spinner.
 */
export function historyMode(from: FunnelScreen | null): 'push' | 'replace' {
    return from === 'build' || from === 'paying' ? 'replace' : 'push';
}
