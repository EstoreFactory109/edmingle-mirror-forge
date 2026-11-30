import { useEffect, useMemo, useRef, useState } from 'react';
import './P101Funnel.css';
import bundledLogo from './assets/p101-logo.png';
import bundledTrainerPhoto from './assets/rita.avif';
import { bareBatchTime, computeWeekFromDueDate, dayLabel, firstDebitDate, formatDebitDate, formatINR, interpolate, periodAdjective, periodVars, periodWord } from '@/lib/funnelCopy';
import { DEFAULT_COUNTRY_CODE, isValidNationalNumber, splitDialCode } from '@/lib/countryCodes';
import { canEnterFromHistory, historyMode, pathFor, type FunnelLocation } from '@/lib/funnelRoutes';
import type { FunnelData, FunnelQuizOption } from '@/types/funnel';
import FunnelAuthGate from './FunnelAuthGate';
import PhoneField from './PhoneField';

/**
 * The P101 funnel template.
 *
 * A pure view: it renders whatever `data` says and owns no data of its own. It
 * makes no network calls, reads no URL, and sets no document title — the
 * container (FunnelPage / FunnelPreview) owns all of that.
 *
 * Two seams connect it to the rest of the product, and both are injected so
 * that neither registration nor billing leaks into a presentation component:
 *
 *   onLeadCapture  called when the final quiz step is submitted.
 *   onCheckout     called when the visitor approves the mandate.
 *
 * State stores option IDs, never labels. The original version compared display
 * strings (`restrict === 'Yes, some restrictions'`) in three places, which meant
 * rewording an option silently broke the branching. Behaviour now travels with
 * the data as `restricts_exercise` / `includes_partner_seat` flags.
 */

type Screen = 'quiz' | 'build' | 'language' | 'plan' | 'thanks' | 'checkout' | 'paying' | 'verify';

export interface LeadCapturePayload {
  name: string;
  /** National digits only; the dial code travels separately. */
  phone: string;
  /** Dial code with no "+", e.g. "91". */
  country_code: string;
  /** questionId -> optionId, plus the slider value under its question id. */
  answers: Record<string, string | number>;
}

export interface AddressPayload {
  line: string;
  city: string;
  pincode: string;
}

export interface CheckoutPayload {
  courseId: string;
  name: string;
  phone: string;
  country_code: string;
  batchOptionId: string;
  batchId: string | null;
  answers: Record<string, string | number>;
  /** The language picked on the language screen, when the funnel has one. */
  languageOptionId?: string | null;
}

export interface P101FunnelTemplateProps {
  data: FunnelData;
  onLeadCapture?: (payload: LeadCapturePayload) => Promise<{
    requiresOtp?: boolean;
    phone?: string;
    existingAccount?: boolean;
    alreadyEnrolled?: boolean;
    courseId?: string | null;
  } | void>;
  /** The number already has an account: send her to the app's login, then to the course. */
  onExistingAccountLogin?: (payload: { phone: string; courseId: string | null; alreadyEnrolled: boolean }) => void;
  onCheckout?: (payload: CheckoutPayload) => Promise<void> | void;
  /** Persists the courier address captured on the thank-you screen. */
  onSaveAddress?: (payload: AddressPayload) => Promise<void> | void;
  /** Deep-link entry, honoured by the container only in dev/preview. */
  initialScreen?: Screen | null;
  initialStep?: number | null;
  initialSticky?: boolean;
  initialExitOpen?: boolean;
  /** Admin preview: re-enables the QA-only "replay" affordance. */
  isPreview?: boolean;
  /** True once a session exists. Screens after the quiz require it. */
  isAuthenticated?: boolean;
  /** True once the phone behind that session has been proven by OTP. */
  isPhoneVerified?: boolean;
  /** Auth is still rehydrating; the gate must not flash before it settles. */
  authLoading?: boolean;
  /** Fired when the visitor completes the OTP gate, proving her phone. */
  onPhoneVerified?: () => void;
  /**
   * Polls the mandate's real state. Returning null means "unknown, keep
   * waiting" rather than "failed".
   */
  onPollStatus?: () => Promise<{ state: string; failureReason?: string | null } | null>;
  /** Reports a decline surfaced by the checkout itself. */
  onCheckoutFailed?: (reason: string) => void;
  /**
   * Post-purchase WhatsApp verification, on the thank-you screen.
   *
   * `onSendPhoneOtp` accepts the number the customer wants to be reached on,
   * which may differ from the one they signed up with — correcting a typo
   * here is the whole point, since every joining link goes to it.
   */
  onSendPhoneOtp?: (phone: string, countryCode: string) => Promise<void>;
  onConfirmPhoneOtp?: (otp: string) => Promise<void>;
  /**
   * The number on the logged-in account, dial-code qualified.
   *
   * Prefills the verification field when the funnel's own state has been lost
   * — which is the NORMAL case here, since returning from the UPI app is a
   * fresh page load. Without it a paying customer would face a blank field.
   */
  accountPhone?: string | null;
  /**
   * Mirrors the current screen into the URL. Not passed by the admin preview,
   * which then never touches the address bar.
   */
  onScreenChange?: (location: FunnelLocation, mode: 'push' | 'replace') => void;
  /**
   * A back/forward step in the browser. Obeyed only when it makes sense for
   * where she is in the flow (see canEnterFromHistory); otherwise the URL is
   * snapped back through onScreenChange.
   */
  historyRequest?: (FunnelLocation & { id: number }) | null;
  /**
   * The batch and language chosen before the UPI hand-off, for a page that
   * reopens on the payment screens with its memory gone. Without it the
   * thank-you line would name the first batch rather than hers.
   */
  initialSelection?: { batchOptionId: string; languageOptionId: string | null } | null;
}

/**
 * Screens that require a session.
 *
 * `build` stays public on purpose: it shows a generic animation with no user
 * data, and it is the natural place to hide the registration round trip.
 */
const PROTECTED_SCREENS: ReadonlySet<Screen> = new Set(['language', 'plan', 'checkout', 'paying', 'thanks', 'verify']);

interface FunnelState {
  screen: Screen;
  step: number;
  /** The week the visitor is in, computed from dueDate (see computeWeekFromDueDate). */
  week: number;
  /** "YYYY-MM-DD" from the date input on the first quiz question. */
  dueDate: string;
  /** questionId -> chosen optionId. */
  answers: Record<string, string>;
  name: string;
  /** Surname. Optional — the Profile schema allows funnel signups without one. */
  lastName: string;
  /** National digits only; the dial code lives in countryCode. */
  phone: string;
  /** Dial code with no "+", e.g. "91". */
  countryCode: string;
  batchOptionId: string;
  languageOptionId: string | null;
  faq: string | null;
  bandOpen: number;
  sticky: boolean;
  video: boolean;
  exitOpen: boolean;
  exitDone: boolean;
  build: number;
  addressSaved: boolean;
  consent: boolean;
}

export default function P101FunnelTemplate({
  data,
  onLeadCapture,
  onExistingAccountLogin,
  onCheckout,
  onSaveAddress: onSaveAddressProp,
  initialScreen = null,
  initialStep = null,
  initialSticky = false,
  initialExitOpen = false,
  isPreview = false,
  isAuthenticated = false,
  isPhoneVerified = false,
  authLoading = false,
  onPhoneVerified,
  onPollStatus,
  onCheckoutFailed: _onCheckoutFailed,
  onSendPhoneOtp,
  onConfirmPhoneOtp,
  accountPhone = null,
  initialAnswers = null,
  initialWeek = null,
  initialDueDate = null,
  onRequestDemo,
  onScreenChange,
  historyRequest = null,
  initialSelection = null,
}: P101FunnelTemplateProps) {
  const { offer, branding, content, trainer } = data;
  const questions = content.quiz.questions;

  /**
   * Quiz copy with defaults.
   *
   * A funnel is a snapshot: a copy field added to the seed AFTER a funnel was
   * generated is `undefined` on that funnel forever, and rendered raw it shows
   * as an empty label. Falling back here means new copy reaches existing
   * funnels immediately, with no data migration and nothing to re-generate.
   */
  const quizCopy = {
    name_label: content.quiz.name_label || 'First name',
    name_placeholder: content.quiz.name_placeholder || 'Ananya',
    last_name_label: content.quiz.last_name_label || 'Last name',
    last_name_placeholder: content.quiz.last_name_placeholder || 'Shah',
    due_date_label: content.quiz.due_date_label || 'Expected due date',
    show_due_date: content.quiz.show_due_date !== false,
    week_unit_label: content.quiz.week_unit_label || 'weeks pregnant',
    phone_label: content.quiz.phone_label || 'WhatsApp number',
    phone_placeholder: content.quiz.phone_placeholder || '98765 43210',
    continue_cta: content.quiz.continue_cta || 'Continue',
    submit_cta: content.quiz.submit_cta || 'See my plan',
    form_note: content.quiz.form_note || '',
    // Falls back rather than reading blank: a funnel generated before this
    // field existed has no welcome_text in its snapshot, and resync only
    // refreshes offer copy, so the default is what those pages actually show.
    welcome_text: content.quiz.welcome_text || 'Welcome to {{org_name}}',
  };
  const totalSteps = questions.length;

  // The contact step is the LAST question, never a hardcoded index: adding a
  // profile question must not silently move the registration boundary.
  const contactStepIndex = totalSteps - 1;

  const sliderQuestion = questions.find((q) => q.kind === 'slider');
  const sliderConfig = sliderQuestion?.slider;

  const [s, setS] = useState<FunnelState>(() => ({
    screen: initialScreen ?? 'quiz',
    step: initialStep ?? 0,
    week: initialWeek ?? sliderConfig?.default ?? 24,
    dueDate: initialDueDate ?? '',
    answers: initialAnswers ?? {},
    // data.viewer.first_name is present for a signed-in read, and is the only
    // source of a name on a deep link — component state starts empty there, so
    // without this the plan screen greets a returning customer anonymously.
    name: data.viewer?.first_name ?? '',
    lastName: '',
    phone: '',
    countryCode: DEFAULT_COUNTRY_CODE.code,
    batchOptionId: initialSelection?.batchOptionId || (content.batch_options[0]?.id ?? ''),
    languageOptionId: initialSelection?.languageOptionId ?? data.language_options?.[0]?.id ?? null,
    faq: null,
    bandOpen: 0,
    sticky: initialSticky,
    video: false,
    exitOpen: initialExitOpen,
    exitDone: initialExitOpen,
    build: initialScreen === 'build' ? 3 : 0,
    addressSaved: false,
    consent: false,
  }));

  // In-flight guard for the registration round trip. The original had none, so
  // a double-tap on "See my plan" fired two submissions.
  const [submitting, setSubmitting] = useState(false);
  const [leadError, setLeadError] = useState<string | null>(null);

  // Courier address. The original inputs were uncontrolled and their values
  // thrown away, while the order rows promise a couriered printed guide — so we
  // were taking money for a physical product and discarding where to send it.
  const [address, setAddress] = useState({ line: '', city: '', pincode: '' });
  const [savingAddress, setSavingAddress] = useState(false);

  /**
   * The thank-you screen's WhatsApp verification step.
   *
   * Seeded from the number used at registration but editable, so a customer
   * who mistyped it can still receive the product they just paid for.
   */
  const [verify, setVerify] = useState({
    phone: '',
    countryCode: DEFAULT_COUNTRY_CODE.code,
    otp: '',
    sent: false,
    busy: false,
    done: false,
    error: null as string | null,
  });

  /**
   * The 'paying' screen's own state machine.
   *
   * Separate from the funnel screen because UPI approval leaves the browser:
   * the checkout callback firing is a hint, and the real answer comes from
   * polling the server. `opening` covers the whole wait; `failed` is only ever
   * set from an explicit decline or a genuine timeout.
   */
  /** The exit popup's demo request: idle -> sending -> sent, or an error. */
  const [demo, setDemo] = useState<{ sending: boolean; sent: boolean; error: string | null }>({
    sending: false, sent: false, error: null,
  });

  /**
   * The visitor postponed verifying their number.
   *
   * Shows the same thank-you content as a verified finish, because the part
   * that thank-you describes — the purchase — really is complete. It stays
   * reversible: the card comes back from the link underneath.
   */
  const [verifySkipped, setVerifySkipped] = useState(false);

  /** Set when the number already has an account — she is sent to log in to the app instead. */
  const [existingAccount, setExistingAccount] = useState<{ alreadyEnrolled: boolean; courseId: string | null } | null>(null);

  const [payStage, setPayStage] = useState<'opening' | 'verifying' | 'failed' | 'timeout'>('opening');
  const [payReason, setPayReason] = useState<string | null>(null);
  const [payElapsed, setPayElapsed] = useState(0);

  /**
   * The in-funnel auth gate.
   *
   * `pendingScreen` is where the visitor was heading, so she lands exactly there
   * once the session is live rather than being dumped back at the start.
   */
  const [authGate, setAuthGate] = useState<{
    open: boolean;
    pendingScreen: Screen | null;
    phone: string;
    heading: string;
    body: string;
  }>({ open: false, pendingScreen: null, phone: '', heading: '', body: '' });

  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const touchY = useRef(0);

  /**
   * Always-current auth flag, for use inside timers.
   *
   * The build animation schedules goScreen('plan') BEFORE registration has
   * finished, so a closure captured at schedule time still believes the visitor
   * is anonymous — which sent a freshly-registered customer to the OTP gate
   * instead of her plan. A ref is read at fire time, so it sees the session that
   * registration just established.
   */
  const isAuthedRef = useRef(isAuthenticated);
  useEffect(() => { isAuthedRef.current = isAuthenticated; }, [isAuthenticated]);

  /**
   * How far she has got this visit, for the back-button guard. Refs rather than
   * state because nothing renders from them; they are read when a history step
   * arrives.
   */
  const registeredRef = useRef(false);
  const paidRef = useRef(false);

  const patch = (partial: Partial<FunnelState>) => setS((prev) => ({ ...prev, ...partial }));

  /**
   * Prefills the verification field on ARRIVAL at that screen.
   *
   * Tied to arrival rather than to the address save that usually precedes it,
   * because the common way to reach this screen is a fresh page load —
   * returning from the UPI app loses all component state — and a paying
   * customer must not be met with a blank number field.
   */
  useEffect(() => {
    if (s.screen !== 'verify') return;
    setVerify((v) => {
      if (v.phone || v.sent || v.done) return v;
      const seed = s.phone ? { countryCode: s.countryCode, phone: s.phone } : splitDialCode(accountPhone);
      return { ...v, ...seed };
    });
  }, [s.screen, s.phone, s.countryCode, accountPhone]);

  const goScreen = (screen: Screen) => {
    // Client-side gating is UX, not security — every endpoint behind these
    // screens is independently authenticated. This exists so a logged-out
    // visitor sees the funnel's own OTP card instead of a broken page.
    if (PROTECTED_SCREENS.has(screen) && !isAuthedRef.current) {
      setAuthGate({
        open: true,
        pendingScreen: screen,
        phone: '',
        heading: 'Enter your WhatsApp number',
        body: 'We will send a 6-digit code so we can open your plan.',
      });
      return;
    }
    patch({ screen, sticky: false });
    window.scrollTo(0, 0);
    if (screen === 'build') runBuild();
  };

  const runBuild = () => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
    [700, 1700, 2700].forEach((t, i) => {
      timers.current.push(setTimeout(() => patch({ build: i + 1 }), t));
    });
    timers.current.push(setTimeout(() => goScreen((data.language_options?.length ?? 0) > 1 ? 'language' : 'plan'), 4000));
  };

  // ---------------------------------------------------------------------
  // Derived offer values. Every amount and date the page shows comes from
  // here, so the offer block, order rows, mandate facts, sticky bar, consent
  // text and FAQ cannot disagree with each other.
  // ---------------------------------------------------------------------
  const startDate = useMemo(
    () => formatDebitDate(firstDebitDate(offer.first_period_days)),
    [offer.first_period_days],
  );

  const selectedLanguageOption = (data.language_options ?? []).find((option) => option.id === s.languageOptionId)
    ?? data.language_options?.[0]
    ?? null;
  const activeCourseId = selectedLanguageOption?.course_id ?? data.course_id;
  const activeBatchOptions = selectedLanguageOption?.batch_options?.length
    ? selectedLanguageOption.batch_options
    : content.batch_options;
  const batchOption = activeBatchOptions.find((b) => b.id === s.batchOptionId) ?? activeBatchOptions[0];

  const copyVars = useMemo(() => ({
    first_amount: formatINR(offer.first_period_amount),
    recurring_amount: formatINR(offer.recurring_amount),
    mandate_max: formatINR(offer.mandate_max_amount),
    first_period_days: offer.first_period_days,
    first_debit_day: offer.first_period_days + 1,
    start_date: startDate,
    name: s.name.trim(),
    week: s.week,
    remaining: Math.max(content.hero.total_weeks - s.week, 0),
    batch_time: batchOption?.label ?? '',
    org_name: branding.org_name ?? '',
    support_phone: branding.support_phone ?? '',
    ...periodVars(offer.recurring_interval),
  }), [offer, startDate, s.name, s.week, content.hero.total_weeks, batchOption?.label, branding.org_name, branding.support_phone]);

  const t = (template: string | undefined | null, extra?: Record<string, string | number>) =>
    interpolate(template, { ...copyVars, ...extra });

  // ---------------------------------------------------------------------
  // Branching, driven by data flags rather than string comparison.
  // ---------------------------------------------------------------------
  const pickedOptions = useMemo<FunnelQuizOption[]>(
    () => questions.flatMap((q) => {
      const picked = s.answers[q.id];
      const opt = q.options?.find((o) => o.id === picked);
      return opt ? [opt] : [];
    }),
    [questions, s.answers],
  );

  const restricted = pickedOptions.some((o) => o.restricts_exercise);
  const showPartnerBonus = pickedOptions.some((o) => o.includes_partner_seat);

  /** Restricted variant wins when the visitor's doctor has restricted exercise. */
  const titleFor = (item: { title?: string; session_title?: string; restricted_title?: string }) =>
    (restricted && item.restricted_title) || item.title || item.session_title || '';

  // Sticky bar + exit-intent listeners.
  //
  // Deep-link entry is NOT read here any more — the container passes it in as
  // initialScreen/initialStep, and gates it to dev and admin preview. An
  // indexed or forwarded `?screen=thanks` on a live URL would otherwise show a
  // fake "payment received" page to someone who paid nothing.
  //
  // The thresholds below (scrollY > 300, clientY <= 4, dy > 130) are template
  // constants on purpose: they are interaction tuning from the design brief's
  // mobile rules, not campaign content, so they stay in code.
  useEffect(() => {
    const onScroll = () => {
      setS((prev) => {
        const shouldStick = prev.screen === 'plan' && window.scrollY > 300;
        return shouldStick === prev.sticky ? prev : { ...prev, sticky: shouldStick };
      });
    };
    const onMouseOut = (e: MouseEvent) => {
      setS((prev) => {
        if (prev.screen !== 'plan' || prev.exitDone) return prev;
        if (e.clientY <= 4 || (e.relatedTarget === null && e.clientY < 40)) {
          return { ...prev, exitOpen: true, exitDone: true };
        }
        return prev;
      });
    };
    const onTouchStart = (e: TouchEvent) => { touchY.current = e.touches[0].clientY; };
    const onTouchEnd = (e: TouchEvent) => {
      setS((prev) => {
        if (prev.screen !== 'plan' || prev.exitDone) return prev;
        const dy = e.changedTouches[0].clientY - touchY.current;
        if (window.scrollY < 8 && dy > 130) return { ...prev, exitOpen: true, exitDone: true };
        return prev;
      });
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    document.addEventListener('mouseout', onMouseOut);
    document.addEventListener('touchstart', onTouchStart, { passive: true });
    document.addEventListener('touchend', onTouchEnd, { passive: true });

    return () => {
      window.removeEventListener('scroll', onScroll);
      document.removeEventListener('mouseout', onMouseOut);
      document.removeEventListener('touchstart', onTouchStart);
      document.removeEventListener('touchend', onTouchEnd);
      timers.current.forEach(clearTimeout);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ---------------------------------------------------------------------
  // Week one: one row per scheduled day.
  //
  // The time string is assembled here rather than stored, because a row with
  // fixed_start_time === null follows whichever batch slot the visitor picked.
  // ---------------------------------------------------------------------
  const weekOneRows = useMemo(() => {
    return content.week_one.rows.map((row) => {
      const session = titleFor(row);
      let time: string;
      if (row.mode === 'none') {
        time = row.note || '';
      } else {
        /**
         * Neither the start time nor the duration is shown any more.
         *
         * Every session follows the batch time the visitor picked, and every
         * class is 60 minutes — both facts are now stated ONCE on the pricing
         * section rather than repeated against seven rows. The admin editor no
         * longer collects either field, but funnels saved before that change
         * still carry the old values, so they are ignored here rather than
         * relied on being absent.
         *
         * "live" reads as a scheduling mode; "Guided" describes what the
         * session actually is, which is what the customer is buying.
         */
        time = row.mode === 'recorded' ? 'Recorded' : 'Guided';
      }
      return { day: dayLabel(row.day_of_week), session, time };
    });
  }, [content.week_one.rows, restricted]);

  // ---------------------------------------------------------------------
  // Module strip: 4-week windows forward from the visitor's current week,
  // each labelled by the phase band its END week falls into.
  // ---------------------------------------------------------------------
  const moduleById = useMemo(
    () => new Map(content.modules.map((m) => [m.id, m])),
    [content.modules],
  );

  const monthCards = useMemo(() => {
    const total = content.hero.total_weeks;
    const cards: {
      i: number; open: boolean; first: boolean; tag: string; tone: string;
      range: string; focus: string; modules: string[]; count: string;
    }[] = [];

    let start = Math.min(s.week, total - 1);
    let i = 0;
    while (start < total) {
      const end = Math.min(start + 4, total);
      const band = content.bands.find((b) => end >= b.from_week && end <= b.to_week)
        ?? content.bands[content.bands.length - 1];

      const mods = (band?.module_ids ?? [])
        .map((id) => moduleById.get(id))
        // An unresolved id is dropped rather than rendered as "undefined".
        .filter((m): m is NonNullable<typeof m> => !!m)
        .map((m) => titleFor(m));

      cards.push({
        i,
        open: s.bandOpen === i,
        first: i === 0,
        tag: i === 0 ? content.band_labels.first_tag : t(content.band_labels.nth_tag_template, { n: i + 1 }),
        tone: `var(${i === 0 ? content.band_labels.first_tone_var : content.band_labels.nth_tone_var})`,
        range: `Weeks ${start + 1}–${end}`,
        focus: band?.focus ?? '',
        modules: mods,
        count: t(content.band_labels.count_template, { count: mods.length }),
      });
      start = end;
      i++;
    }
    return cards;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.week, s.bandOpen, restricted, content.bands, content.hero.total_weeks, moduleById]);

  const months = Math.floor(s.week / 4.345);
  const remaining = Math.max(content.hero.total_weeks - s.week, 0);

  // Triple fallback: a deleted or unanswered concern must never blank the
  // money page's headline.
  const concernCopy =
    content.concerns.find((c) => c.option_id === s.answers.concern)
    ?? content.concerns.find((c) => c.option_id === content.concern_fallback_option_id)
    ?? content.concerns[0];

  const phoneOk = isValidNationalNumber(s.countryCode, s.phone);
  // Either proven in this visit, or already proven on the account.
  const verifyDone = verify.done || isPhoneVerified;
  /** Whether to show the closing thank-you rather than the verify card. */
  const verifyClosed = verifyDone || verifySkipped;
  /** tel: and wa.me both want the number without spaces. */
  const supportPhoneDigits = (branding.support_phone ?? '').replace(/[^\d+]/g, '');
  const nameOk = s.name.trim().length > 1;

  // First quiz question: name + due date. Week is computed, never typed.
  const nameDateWeek = computeWeekFromDueDate(s.dueDate);

  /**
   * What actually goes to the server for the pregnancy question — never the
   * leftover UI default.
   *
   * `s.week` starts at `sliderConfig?.default ?? 24` and, when show_due_date
   * is off, nothing on this screen ever changes it: the due-date input is not
   * rendered, so `nameDateWeek` stays null and the Continue button's fallback
   * (`nameDateWeek ?? s.week`) sends 24 as if she had typed it. The server then
   * treats 24 as a real self-report and derives a due date from it — a "trying
   * to conceive" visitor on a funnel with the due-date question explicitly
   * turned off would be recorded as pregnant, 24 weeks, with a fabricated due
   * date computed from today. That polluted a real profile and then sized her
   * mandate against a pregnancy that was never reported.
   *
   * Guarded here rather than by changing what `s.week` IS, because `s.week`
   * is used throughout this component for the plan/module personalisation
   * that still needs a concrete number to render; only the OUTBOUND payload
   * needs to distinguish "she told us" from "this is just where the slider
   * sits by default".
   */
  const pregnancyAnswers = quizCopy.show_due_date
    ? { [sliderQuestion?.id ?? 'week']: s.week, due_date: s.dueDate }
    : {};
  const nameDateMonths = nameDateWeek !== null ? Math.floor(nameDateWeek / 4.345) : 0;
  const nameDateReady = nameOk && (!quizCopy.show_due_date || nameDateWeek !== null);
  const ready = phoneOk && nameOk;
  const payReady = ready && s.consent;

  /**
   * She paid the ₹99 week already, cancelled the mandate, and has come back.
   * The week is hers — she is usually still inside it — so she is restarting
   * the monthly plan, not buying the week a second time.
   */
  const trialAlreadyPaid = Boolean(data.viewer?.trial_already_paid);
  const restartDebitDate = useMemo(() => {
    if (!data.viewer?.trial_first_debit_on) return startDate;
    const parsed = new Date(data.viewer.trial_first_debit_on);
    return Number.isNaN(parsed.getTime()) ? startDate : formatDebitDate(parsed);
  }, [data.viewer?.trial_first_debit_on, startDate]);

  /**
   * The configured CTA sells the week ("Start my week for ₹99"), which is the
   * wrong promise for someone who already owns it and is only restarting the
   * billing. Derived once so the offer button and the pay button agree.
   */
  const primaryCta = trialAlreadyPaid ? 'Restart my plan' : t(offer.cta_primary);

  const orderRows = useMemo(() => {
    const rows = offer.order_rows.map((r) => ({ label: t(r.label), sub: t(r.sub), value: t(r.value) }));
    if (!trialAlreadyPaid) return rows;

    /**
     * Replaced wholesale rather than patched. The configured rows are written
     * around a first purchase — "Due today: ₹99", "P101 first week, live" — and
     * substituting ₹0 into them produces sentences that read as a bug ("₹0 buys
     * the week outright"). These are built from the live amounts, so they
     * cannot drift from what is actually charged.
     */
    return [
      {
        label: 'Your first week',
        sub: 'Already paid — you keep the access you bought',
        value: 'Paid',
      },
      {
        label: `Then ${formatINR(offer.recurring_amount)} a ${periodWord(offer.recurring_interval)}`,
        sub: `First debit on ${restartDebitDate}, cancel any time before it`,
        value: formatINR(offer.recurring_amount),
      },
      {
        label: 'Due today',
        sub: `Nothing — you are only restarting the ${periodAdjective(offer.recurring_interval)} plan`,
        value: formatINR(0),
      },
    ];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [offer.order_rows, offer.recurring_amount, offer.recurring_interval, copyVars, trialAlreadyPaid, restartDebitDate]);

  const mandateFacts = useMemo(
    () => offer.mandate_facts.map((f) => t(f)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [offer.mandate_facts, copyVars],
  );

  const onPick = (questionId: string, optionId: string, step: number) => {
    patch({ answers: { ...s.answers, [questionId]: optionId }, step: step + 1 });
  };

  const onSubmitForm = async () => {
    if (!ready || submitting) return;
    setSubmitting(true);
    // The build animation doubles as the loading window for the round trip.
    patch({ build: 0, bandOpen: 0 });
    goScreen('build');
    try {
      const result = await onLeadCapture?.({
        name: [s.name.trim(), s.lastName.trim()].filter(Boolean).join(' '),
        phone: s.phone,
        country_code: s.countryCode,
        answers: { ...s.answers, ...pregnancyAnswers },
      });

      // The number already has an account: no session is handed out, and she
      // is asked to log in to the app and buy there.
      if (result && result.existingAccount) {
        timers.current.forEach(clearTimeout);
        setExistingAccount({ alreadyEnrolled: !!result.alreadyEnrolled, courseId: result.courseId ?? null });
      } else {
        registeredRef.current = true;
      }
    } catch {
      // Never leave the visitor watching an animation that will not finish.
      timers.current.forEach(clearTimeout);
      setLeadError('We could not save your details. Please try again.');
      patch({ screen: 'quiz', step: contactStepIndex });
    } finally {
      setSubmitting(false);
    }
  };

  const goToCheckout = () => {
    patch({ exitDone: true, exitOpen: false });

    // WhatsApp verification deliberately does NOT gate the payment. It happens
    // on the thank-you screen instead, after the address is saved, where the
    // customer can also correct the number. Putting it here cost sales at the
    // highest-intent moment; putting it there still validates the number the
    // product is delivered over, and lets a typo be fixed rather than just
    // caught.
    goScreen('checkout');
  };

  const onPay = async () => {
    if (!payReady) return;
    patch({ exitDone: true, exitOpen: false });
    setPayStage('opening');
    setPayReason(null);
    setPayElapsed(0);
    goScreen('paying');
    await onCheckout?.({
      courseId: activeCourseId,
      name: [s.name.trim(), s.lastName.trim()].filter(Boolean).join(' '),
      phone: s.phone,
      country_code: s.countryCode,
      batchOptionId: s.batchOptionId,
      batchId: batchOption?.batch_id ?? null,
      languageOptionId: s.languageOptionId,
      answers: { ...s.answers, ...pregnancyAnswers },
    });
  };

  const chooseLanguage = (languageId: string) => {
    const option = data.language_options?.find((item) => item.id === languageId);
    patch({
      languageOptionId: languageId,
      batchOptionId: option?.batch_options?.[0]?.id ?? content.batch_options[0]?.id ?? ''
    });
  };

  const onSaveAddress = async () => {
    if (savingAddress) return;
    setSavingAddress(true);
    try {
      await onSaveAddressProp?.({ ...address });
      patch({ addressSaved: true });
      // Straight on to WhatsApp verification. Saving the address is the last
      // thing we need typed, so this is where confirming the delivery channel
      // costs the customer the least.
      goScreen('verify');
    } catch {
      // Leave the button in its unsaved state so the visitor can retry; the
      // container surfaces the reason.
    } finally {
      setSavingAddress(false);
    }
  };

  const onBookDemo = async () => {
    if (demo.sending || demo.sent) return;
    setDemo({ sending: true, sent: false, error: null });
    try {
      await onRequestDemo?.();
      // Deliberately leaves the popup open: the confirmation IS the point, and
      // closing it would leave the visitor unsure whether anything was sent.
      setDemo({ sending: false, sent: true, error: null });
      patch({ exitDone: true });
    } catch (error) {
      setDemo({
        sending: false, sent: false,
        error: error instanceof Error ? error.message : 'We could not send it. Please try again.',
      });
    }
  };

  const onSendVerifyOtp = async () => {
    if (verify.busy || !isValidNationalNumber(verify.countryCode, verify.phone)) return;
    setVerify((v) => ({ ...v, busy: true, error: null }));
    try {
      await onSendPhoneOtp?.(verify.phone, verify.countryCode);
      setVerify((v) => ({ ...v, busy: false, sent: true, otp: '' }));
    } catch (error) {
      setVerify((v) => ({
        ...v, busy: false,
        error: error instanceof Error ? error.message : 'We could not send the code. Please try again.',
      }));
    }
  };

  const onConfirmVerifyOtp = async () => {
    if (verify.busy || verify.otp.length < 4) return;
    setVerify((v) => ({ ...v, busy: true, error: null }));
    try {
      await onConfirmPhoneOtp?.(verify.otp);
      setVerify((v) => ({ ...v, busy: false, done: true }));
      // The number is now proven, and may have changed — keep the funnel's own
      // copy in step so the WhatsApp links below point at the right place.
      patch({ phone: verify.phone, countryCode: verify.countryCode });
      onPhoneVerified?.();
    } catch (error) {
      setVerify((v) => ({
        ...v, busy: false,
        error: error instanceof Error ? error.message : 'That code was not right.',
      }));
    }
  };

  const onRestart = () => {
    patch({
      step: 0, name: '', lastName: '', phone: '', countryCode: DEFAULT_COUNTRY_CODE.code, week: sliderConfig?.default ?? 24, dueDate: '', answers: {},
      build: 0, exitDone: false, addressSaved: false, consent: false,
    });
    goScreen('quiz');
  };

  /** wa.me links, built from the branding number so nothing is hardcoded. */
  const waLink = (text?: string) => {
    const number = (branding.whatsapp_number || '').replace(/\D/g, '');
    if (!number) return '';
    const query = text ? `&text=${encodeURIComponent(t(text))}` : '';
    return `https://api.whatsapp.com/send?phone=${number}${query}`;
  };
  const whatsappJoinUrl = waLink(branding.whatsapp_join_text);
  const whatsappDemoUrl = waLink(branding.whatsapp_demo_text);

  /**
   * "Ananya, your week starts tomorrow" vs "Your week starts tomorrow".
   *
   * The template carries the personalised form; dropping the name means
   * re-capitalising whatever follows it, since the sentence now starts there.
   */
  const thanksTitle = useMemo(() => {
    const template = content.thanks.title_template;
    if (s.name.trim()) return interpolate(template, copyVars);
    const withoutName = template.replace(/^\{\{\s*name\s*\}\}\s*,\s*/, '');
    const bare = interpolate(withoutName, copyVars);
    return bare.charAt(0).toUpperCase() + bare.slice(1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [content.thanks.title_template, s.name, copyVars]);

  /**
   * The week heading renders its number at nearly double the surrounding size,
   * so the template is split around {{week}} rather than interpolated whole —
   * the number has to land inside its own element.
   */
  const planHeading = useMemo(() => {
    const [before, after = ''] = content.hero.week_heading_template.split(/\{\{\s*week\s*\}\}/);
    return { before, after };
  }, [content.hero.week_heading_template]);

  /**
   * Copy for the paying screen, by stage and elapsed time.
   *
   * Notably it NEVER says "failed" on a timeout: at that point the ₹99 may well
   * have been captured, so telling her it failed would be both wrong and the
   * fastest route to a chargeback.
   */
  const payCopy = useMemo(() => {
    if (payStage === 'failed') {
      return {
        title: 'That payment did not go through',
        body: payReason ?? 'Your bank declined the mandate. Nothing has been charged.',
        showRecheck: false, showRetry: true, showSupport: true,
      };
    }
    if (payStage === 'timeout') {
      return {
        title: "We haven't heard back yet",
        body: `If ${formatINR(offer.first_period_amount)} was debited, your access is already active — check WhatsApp, or message us and we will confirm.`,
        showRecheck: true, showRetry: false, showSupport: true,
      };
    }
    if (payStage === 'verifying') {
      return { title: 'Confirming with your bank', body: 'This takes a few seconds.', showRecheck: false, showRetry: false, showSupport: false };
    }
    if (payElapsed > 60) {
      return {
        title: 'Still waiting for your UPI app',
        body: 'This can take up to a minute. Approve the mandate there and come back.',
        showRecheck: true, showRetry: false, showSupport: false,
      };
    }
    if (payElapsed > 20) {
      return {
        title: 'Opening your UPI app',
        body: `Approve ${formatINR(offer.first_period_amount)} and the mandate there. This can take up to a minute.`,
        showRecheck: false, showRetry: false, showSupport: false,
      };
    }
    return {
      title: 'Opening your UPI app',
      body: `Approve ${formatINR(offer.first_period_amount)} and the mandate there. Do not close this screen.`,
      showRecheck: false, showRetry: false, showSupport: false,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [payStage, payReason, payElapsed, offer.first_period_amount]);

  const pollNow = async () => {
    if (!onPollStatus) return;
    const status = await onPollStatus();
    if (!status) return;
    if (status.state === 'authenticated' || status.state === 'active') {
      goScreen('thanks');
    } else if (status.state === 'expired') {
      setPayStage('failed');
      setPayReason(status.failureReason ?? 'The approval window closed before the mandate was authorised.');
    }
  };

  /**
   * Polls while the 'paying' screen is up.
   *
   * Backs off as the wait lengthens, and polls IMMEDIATELY when the tab becomes
   * visible again — that is the moment she returns from the UPI app, and waiting
   * out an interval there makes a working payment feel broken.
   */
  useEffect(() => {
    if (s.screen !== 'paying' || !onPollStatus) return;
    if (payStage === 'failed' || payStage === 'timeout') return;

    let cancelled = false;
    let elapsed = 0;

    const tick = async () => {
      if (cancelled) return;
      const status = await onPollStatus();
      if (cancelled) return;

      if (status?.state === 'authenticated' || status?.state === 'active') {
        goScreen('thanks');
        return;
      }
      if (status?.state === 'expired') {
        setPayStage('failed');
        setPayReason(status.failureReason ?? 'The approval window closed.');
        return;
      }

      elapsed += interval() / 1000;
      setPayElapsed(elapsed);
      // ~2.5 minutes, then stop and hand her a way out rather than spinning.
      if (elapsed > 150) {
        setPayStage('timeout');
        return;
      }
      timer = setTimeout(tick, interval());
    };

    const interval = () => (elapsed < 20 ? 2000 : elapsed < 60 ? 3000 : 5000);
    let timer = setTimeout(tick, interval());

    const onVisible = () => { if (document.visibilityState === 'visible') void tick(); };
    document.addEventListener('visibilitychange', onVisible);

    return () => {
      cancelled = true;
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.screen, payStage, onPollStatus]);

  /**
   * Mirrors the screen into the URL.
   *
   * Watches the state rather than wrapping goScreen, so every way of moving —
   * quiz steps, the auth gate landing, the registration error path — is
   * reflected without touching each call site. The first render is skipped:
   * the container has already put the entry screen in the URL.
   */
  const reportedPath = useRef<string | null>(null);
  const reportedScreen = useRef<Screen | null>(null);
  const fromHistory = useRef(false);
  useEffect(() => {
    if (PROTECTED_SCREENS.has(s.screen)) registeredRef.current = true;
    if (s.screen === 'thanks' || s.screen === 'verify') paidRef.current = true;

    const step = s.screen === 'quiz' ? s.step : 0;
    const path = pathFor(s.screen, step);
    const previous = reportedScreen.current;
    const first = reportedPath.current === null;
    const unchanged = path === reportedPath.current;
    reportedPath.current = path;
    reportedScreen.current = s.screen;

    if (fromHistory.current) {
      // The browser already moved the URL here.
      fromHistory.current = false;
      return;
    }
    if (first || unchanged) return;
    onScreenChange?.({ screen: s.screen, step }, historyMode(previous));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.screen, s.step]);

  /** A back/forward step: go there if the flow allows it, else snap the URL back. */
  useEffect(() => {
    if (!historyRequest) return;
    const target = { screen: historyRequest.screen, step: historyRequest.step };
    const current = { screen: s.screen, step: s.screen === 'quiz' ? s.step : 0 };
    if (target.screen === current.screen && target.step === current.step) return;

    const allowed = (target.screen !== 'quiz' || target.step < totalSteps)
      && canEnterFromHistory(s.screen, target, {
        registered: registeredRef.current,
        paid: paidRef.current,
        payInFlight: s.screen === 'paying' && (payStage === 'opening' || payStage === 'verifying'),
      });

    if (!allowed) {
      onScreenChange?.(current, 'replace');
      return;
    }
    fromHistory.current = true;
    setAuthGate((g) => (g.open ? { ...g, open: false } : g));
    patch({
      screen: target.screen,
      ...(target.screen === 'quiz' ? { step: target.step } : {}),
      sticky: false,
      exitOpen: false,
    });
    window.scrollTo(0, 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [historyRequest?.id]);

  const currentQuestion = questions[s.step];
  const stepLabel = t(content.quiz.step_label_template, { n: s.step + 1, total: totalSteps });
  const isSlider = s.screen === 'quiz' && currentQuestion?.kind === 'slider';
  const isChoice = s.screen === 'quiz' && currentQuestion?.kind === 'choice';
  const isForm = s.screen === 'quiz' && currentQuestion?.kind === 'contact';
  const isNameDate = s.screen === 'quiz' && currentQuestion?.kind === 'name_date';

  // Auth is rehydrated from localStorage on mount, so rendering before it
  // settles would flash the OTP card at an already-logged-in visitor.
  if (authLoading) {
    return <div className="p101-root"><div className="p101-app" aria-busy="true" /></div>;
  }

  if (existingAccount) {
    const enrolled = existingAccount.alreadyEnrolled;
    return (
      <div className="p101-root">
        <div className="p101-app">
          <div className="p101-shell">
            <div className="p101-quiz-body">
              <div>
                <h1 className="p101-q-title">
                  {enrolled ? 'You already have this program' : 'You already have an account'}
                </h1>
                <p className="p101-q-sub">
                  {enrolled
                    ? `The number +${s.countryCode} ${s.phone} is already enrolled in this program. Log in to your account to join your classes.`
                    : `The number +${s.countryCode} ${s.phone} is already registered with us. Please log in to your account and purchase the program inside the app.`}
                </p>
              </div>
              <div className="p101-form">
                <button
                  type="button" className="p101-submit-btn"
                  onClick={() => onExistingAccountLogin?.({
                    phone: `${s.countryCode}${s.phone}`,
                    courseId: existingAccount.courseId,
                    alreadyEnrolled: enrolled,
                  })}
                >
                  Log in to my account
                </button>
                <button
                  type="button" className="p101-back-link-btn"
                  onClick={() => {
                    setExistingAccount(null);
                    patch({ screen: 'quiz', step: contactStepIndex });
                  }}
                >
                  Not my number? Change it
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // The gate, and a render-time guard so no other code path can slip a
  // protected screen through even if it bypassed goScreen.
  if (authGate.open || (PROTECTED_SCREENS.has(s.screen) && !isAuthenticated && !isAuthedRef.current)) {
    const pending = authGate.pendingScreen ?? (PROTECTED_SCREENS.has(s.screen) ? s.screen : 'plan');
    return (
      <div className="p101-root">
        <FunnelAuthGate
          initialPhone={authGate.phone}
          heading={authGate.heading || 'Enter your WhatsApp number'}
          body={authGate.body || 'We will send a 6-digit code so we can open your plan.'}
          onAuthenticated={() => {
            onPhoneVerified?.();
            setAuthGate((g) => ({ ...g, open: false }));
            patch({ screen: pending, sticky: false });
            window.scrollTo(0, 0);
          }}
          onCancel={() => {
            setAuthGate((g) => ({ ...g, open: false }));
            patch({ screen: 'quiz', step: contactStepIndex });
          }}
          cancelLabel="Back to my details"
        />
      </div>
    );
  }

  return (
    <div className="p101-root">
      <div className="p101-app">
        <div className="p101-shell">

          {/*
            * Brand mark, on every screen.
            *
            * The plan screen is the exception: there the logo sits in a row
            * beside the rating line and is a size larger, so it renders its own
            * header. Everywhere else it is this centred block, above the sticky
            * progress bar rather than inside it.
            */}
          {s.screen !== 'plan' && (
            <div className="p101-brand-header">
              <img src={branding.logo_url || bundledLogo} alt={branding.logo_alt} className="p101-brand-logo" />
            </div>
          )}

          {s.screen === 'quiz' && (
            <>
              <div className="p101-quiz-header">
                <div className="p101-progress-track">
                  <div className="p101-progress-fill" style={{ width: ((s.step + 1) / totalSteps * 100) + '%' }} />
                </div>
                <div className="p101-quiz-topbar">
                  <button
                    type="button"
                    className="p101-icon-btn"
                    aria-label="Go back"
                    onClick={() => (s.step === 0 ? goScreen('plan') : patch({ step: s.step - 1 }))}
                  >
                    ←
                  </button>
                  <div className="p101-step-label">{stepLabel}</div>
                  <div style={{ width: 48 }} />
                </div>
              </div>

              <div className="p101-quiz-body">
                <div>
                  {/* First screen only — a greeting on every question would read
                      as a bug, and t() resolves {{org_name}}. */}
                  {s.step === 0 && quizCopy.welcome_text && (
                    <p className="p101-q-welcome">{t(quizCopy.welcome_text)}</p>
                  )}
                  {currentQuestion?.intro && <p className="p101-q-intro">{currentQuestion.intro}</p>}
                  <h1 className={'p101-q-title' + (isNameDate ? ' p101-q-title--lead' : '')}>{currentQuestion?.title}</h1>
                  {/* Routed through t() so the contact step's "{{name}}, we'll…"
                      resolves; a no-op for every other question's plain subtitle. */}
                  {currentQuestion?.subtitle && <p className="p101-q-sub">{t(currentQuestion.subtitle)}</p>}
                </div>

                {/* data-clarity-mask: session replay must not capture what she
                    types here. This funnel collects a name, a phone number, a
                    due date and an address — and the due date and week are
                    health data. Masking the container covers every field inside
                    it, including ones added later. */}
                {isNameDate && (
                  <div className="p101-form" data-clarity-mask="true">
                    <label>
                      <span className="p101-field-label">{quizCopy.name_label}</span>
                      <input
                        type="text" autoComplete="given-name" value={s.name}
                        onChange={(e) => patch({ name: e.target.value })}
                        placeholder={quizCopy.name_placeholder} className="p101-text-input"
                      />
                    </label>
                    <label>
                      <span className="p101-field-label">{quizCopy.last_name_label}</span>
                      <input
                        type="text" autoComplete="family-name" value={s.lastName}
                        onChange={(e) => patch({ lastName: e.target.value })}
                        placeholder={quizCopy.last_name_placeholder} className="p101-text-input"
                      />
                    </label>
                    {quizCopy.show_due_date && <label>
                      <span className="p101-field-label">{quizCopy.due_date_label}</span>
                      <input
                        type="date" value={s.dueDate}
                        onChange={(e) => patch({ dueDate: e.target.value })}
                        className="p101-text-input"
                      />
                    </label>}
                    {quizCopy.show_due_date && nameDateWeek !== null && (
                      <div className="p101-week-display">
                        <div className="p101-week-num">{nameDateWeek}</div>
                        <div className="p101-week-caption">{quizCopy.week_unit_label}</div>
                        <div className="p101-week-months">About {nameDateMonths} months, {nameDateWeek - nameDateMonths * 4} weeks in</div>
                      </div>
                    )}
                    <button
                      type="button"
                      className="p101-submit-btn"
                      disabled={!nameDateReady}
                      onClick={() => patch({ week: nameDateWeek ?? s.week, step: Math.min(s.step + 1, contactStepIndex) })}
                    >
                      {quizCopy.continue_cta}
                    </button>
                  </div>
                )}

                {isSlider && (
                  <div className="p101-slider-wrap">
                    <div className="p101-week-display">
                      <div className="p101-week-num">{s.week}</div>
                      <div className="p101-week-caption">{sliderConfig?.unit_label}</div>
                      <div className="p101-week-months">About {months} months, {s.week - months * 4} weeks in</div>
                    </div>
                    <input
                      type="range"
                      min={sliderConfig?.min ?? 4}
                      max={sliderConfig?.max ?? 42}
                      step={sliderConfig?.step ?? 1}
                      value={s.week}
                      onChange={(e) => patch({ week: Number(e.target.value) })}
                      aria-label="Week of pregnancy" className="p101-range"
                    />
                    <div className="p101-range-minmax">
                      <span>{sliderConfig?.min_label}</span><span>{sliderConfig?.max_label}</span>
                    </div>
                    <button type="button" className="p101-primary-btn" onClick={() => patch({ step: Math.min(s.step + 1, contactStepIndex) })}>
                      {quizCopy.continue_cta}
                    </button>
                  </div>
                )}

                {isChoice && (
                  <div className="p101-choice-list">
                    {(currentQuestion?.options ?? []).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        className="p101-choice-btn"
                        onClick={() => onPick(currentQuestion.id, opt.id, s.step)}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                )}

                {isForm && (
                  <div className="p101-form" data-clarity-mask="true">
                    {/* Name was already collected on the first question — this
                        step, matching the design, asks for the phone only. */}
                    <PhoneField
                      countryCode={s.countryCode}
                      phone={s.phone}
                      onCountryChange={(code, clamped) => patch({ countryCode: code, phone: clamped })}
                      onPhoneChange={(digits) => patch({ phone: digits })}
                      label={quizCopy.phone_label}
                      placeholder={quizCopy.phone_placeholder}
                    />
                    <p className="p101-form-note">{quizCopy.form_note}</p>
                    {leadError && <p className="p101-form-error" role="alert">{leadError}</p>}
                    <button
                      type="button"
                      className="p101-submit-btn"
                      disabled={!ready || submitting}
                      onClick={onSubmitForm}
                    >
                      {quizCopy.submit_cta}
                    </button>
                  </div>
                )}
              </div>
            </>
          )}

          {s.screen === 'build' && (
            <div className="p101-build-wrap">
              <div className="p101-build-orb">
                <div className="p101-build-orb-outer" />
                <div className="p101-build-orb-inner" />
                <div className="p101-build-orb-dot" />
              </div>
              <div className="p101-build-lines">
                {content.quiz.build_lines.map((text, i) => (
                  <div key={text} className="p101-build-line" style={{ opacity: s.build > i ? 1 : 0 }}>
                    <span className="p101-build-check">✓</span>
                    <span className="p101-build-text">{text}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {s.screen === 'language' && (
            <div className="p101-thanks-wrap" style={{ justifyContent: 'center' }}>
              <div>
                <div className="p101-thanks-check">🌐</div>
                <h1 className="p101-thanks-title">Choose your class language</h1>
                <p className="p101-thanks-line">Your plan stays the same. We will show batch timings and checkout for the language you choose.</p>
              </div>
              <div className="p101-address-card">
                <div className="p101-cta-col">
                  {(data.language_options ?? []).map((option) => (
                    <button
                      key={option.id}
                      type="button"
                      className="p101-submit-btn"
                      onClick={() => {
                        chooseLanguage(option.id);
                        goScreen('plan');
                      }}
                    >
                      {option.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {s.screen === 'plan' && (
            <>
              <div style={{ paddingBottom: s.sticky ? 96 : 8 }}>
                <div className="p101-plan-header">
                  <img src={branding.logo_url || bundledLogo} alt={branding.logo_alt} className="p101-plan-logo" />
                  {branding.rating_line && <span className="p101-plan-rating">{branding.rating_line}</span>}
                </div>

                <section className="p101-countdown-section">
                  <div className="p101-greeting">
                    {s.name.trim() ? t(content.hero.greeting_template) : content.hero.greeting_anonymous}
                  </div>
                  <h1 className="p101-week-heading">
                    {planHeading.before}<span className="p101-week-big">{s.week}</span>{planHeading.after}
                  </h1>
                  <p className="p101-due-line">
                    {remaining > 0 ? t(content.hero.due_line_template) : content.hero.due_line_done}
                  </p>
                  <div className="p101-week-bar-track">
                    <div
                      className="p101-week-bar-fill"
                      style={{ width: Math.min(s.week / content.hero.total_weeks * 100, 100) + '%' }}
                    />
                  </div>
                  <div className="p101-week-bar-labels">
                    <span>week 1</span><span>{remaining} weeks left</span><span>{`week ${content.hero.total_weeks}`}</span>
                  </div>
                </section>

                <section className="p101-concern-section">
                  <h2 className="p101-concern-headline">{concernCopy?.headline}</h2>
                  <p className="p101-concern-support">
                    {restricted && content.restriction_note
                      ? `${concernCopy?.paragraph} ${content.restriction_note}`
                      : concernCopy?.paragraph}
                  </p>
                </section>

                <section className="p101-months-section">
                  <div className="p101-months-header">
                    <h3>{content.band_labels.section_heading}</h3>
                    <span className="p101-swipe-hint">{content.band_labels.swipe_hint}</span>
                  </div>
                  <div className="p101-months-scroll">
                    {monthCards.map((m) => (
                      <div
                        key={m.i}
                        className={'p101-month-card' + (m.first ? ' p101-month-card--first' : '')}
                        onClick={() => patch({ bandOpen: m.i })}
                      >
                        <div className="p101-month-tag" style={{ color: m.tone }}>{m.tag}</div>
                        <div className="p101-month-range">{m.range}</div>
                        <div className="p101-month-focus">{m.focus}</div>
                        {m.open ? (
                          <div className="p101-month-modules">
                            {m.modules.map((mod) => (
                              <div key={mod} className="p101-month-module-row">
                                <span>·</span><span>{mod}</span>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <div className="p101-month-closed-count">{m.count}</div>
                        )}
                      </div>
                    ))}
                  </div>
                </section>

                <section className="p101-weekone-section">
                  <h3>{content.week_one.heading}</h3>
                  <p className="p101-weekone-note">
                    {restricted ? content.week_one.note_restricted : content.week_one.note}
                  </p>
                  <div className="p101-batch-row">
                    {activeBatchOptions.map((b) => (
                      <button
                        key={b.id} type="button"
                        className={'p101-batch-btn' + (s.batchOptionId === b.id ? ' p101-batch-btn--selected' : '')}
                        onClick={() => patch({ batchOptionId: b.id })}
                      >
                        <span className="p101-batch-time">{bareBatchTime(b.label)}</span> <span className="p101-batch-tz">IST</span>
                      </button>
                    ))}
                  </div>
                  <div className="p101-weekone-list">
                    {weekOneRows.map((d) => (
                      <div key={d.day} className="p101-weekone-row">
                        <div className="p101-weekone-day">{d.day}</div>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div className="p101-weekone-session">{d.session}</div>
                          <div className="p101-weekone-time">{d.time}{d.session && d.time && <span className="p101-weekone-duration">Class Duration : 60 mins</span>}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>

                {trainer && (
                  <section className="p101-rita-section">
                    <div className="p101-rita-row">
                      <img
                        src={trainer.photo_url || bundledTrainerPhoto}
                        alt={trainer.name}
                        className="p101-rita-photo"
                      />
                      <div>
                        <h3 className="p101-rita-name">{trainer.name}</h3>
                        {trainer.bio && <p className="p101-rita-bio">{trainer.bio}</p>}
                      </div>
                    </div>
                    {trainer.video_embed_id && (
                      <div className="p101-video-frame">
                        {!s.video ? (
                          <button type="button" className="p101-video-play-btn" onClick={() => patch({ video: true })}>
                            <span className="p101-video-play-gradient" />
                            <span className="p101-video-play-circle">▶</span>
                            {trainer.video_caption && (
                              <span className="p101-video-play-caption">{trainer.video_caption}</span>
                            )}
                          </button>
                        ) : (
                          <div className="p101-video-embed">
                            <iframe
                              src={`https://www.youtube.com/embed/${trainer.video_embed_id}?autoplay=1&rel=0&modestbranding=1&playsinline=1`}
                              title={trainer.name} allow="autoplay; encrypted-media" allowFullScreen
                            />
                          </div>
                        )}
                      </div>
                    )}
                  </section>
                )}

                <section className="p101-testimonials-section">
                  <h3>{content.testimonials_heading}</h3>
                  <div className="p101-testimonials-scroll">
                    {content.testimonials.map((item) => (
                      <div key={item.id} className="p101-testimonial-card">
                        <p className="p101-testimonial-quote">&ldquo;{item.quote}&rdquo;</p>
                        <div className="p101-testimonial-name">{item.name}</div>
                        {item.meta && <div className="p101-testimonial-meta">{item.meta}</div>}
                      </div>
                    ))}
                  </div>
                </section>

                <section id="p101-offer" className="p101-offer-section">
                  <div className="p101-offer-label">{offer.offer_label}</div>
                  <div className="p101-offer-price-row">
                    <span className="p101-offer-price">{formatINR(offer.first_period_amount)}</span>
                    <span className="p101-offer-price-sub">{t(offer.first_period_label)}</span>
                  </div>
                  <p className="p101-offer-disclosure">{t(offer.disclosure)}</p>
                  {showPartnerBonus && offer.partner_bonus_text && (
                    <div className="p101-partner-bonus">{t(offer.partner_bonus_text)}</div>
                  )}
                  <div className="p101-offer-includes">
                    {offer.includes.map((inc) => (
                      <div key={inc} className="p101-offer-include-row">
                        <span>✓</span><span>{t(inc)}</span>
                      </div>
                    ))}
                    {/* Fixed, not admin-content: every session is 60 minutes for
                        every funnel, so it is stated once here rather than
                        per-session — the week-one schedule below no longer
                        carries a duration per row. */}
                    <div className="p101-offer-include-row">
                      <span>✓</span><span>All classes are 60 minutes, guided</span>
                    </div>
                  </div>
                  <button type="button" className="p101-checkout-btn" onClick={goToCheckout}>{primaryCta}</button>
                  <p className="p101-offer-footnote">{t(offer.footnote)}</p>
                </section>

                <section className="p101-book-section">
                  <div className="p101-book-card p101-bonus-card">
                    <p className="p101-book-caption p101-bonus-title">2 free bonus</p>
                    <div className="p101-offer-includes p101-bonus-list">
                      <div className="p101-offer-include-row"><span>✓</span><span>FAQ videos</span></div>
                      <div className="p101-offer-include-row"><span>✓</span><span>Partner Yoga</span></div>
                    </div>
                  </div>
                </section>

                <section className="p101-faq-section">
                  <h3>{content.faq_heading}</h3>
                  <div className="p101-faq-list">
                    {content.faq.map((item) => {
                      const open = s.faq === item.id;
                      return (
                        <div key={item.id} className="p101-faq-item">
                          <button
                            type="button" className="p101-faq-question"
                            onClick={() => patch({ faq: open ? null : item.id })}
                          >
                            <span>{t(item.question)}</span><span className="p101-faq-sign">{open ? '–' : '+'}</span>
                          </button>
                          {open && <p className="p101-faq-answer">{t(item.answer)}</p>}
                        </div>
                      );
                    })}
                  </div>
                </section>

                {branding.footer_line && <div className="p101-footer-note">{branding.footer_line}</div>}
              </div>

              {s.sticky && (
                <div className="p101-sticky-bar">
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div className="p101-sticky-title">{t(offer.cta_sticky_title)}</div>
                    <div className="p101-sticky-sub">{t(offer.cta_sticky_sub)}</div>
                  </div>
                  <button type="button" className="p101-sticky-btn" onClick={goToCheckout}>{t(offer.cta_sticky_button)}</button>
                </div>
              )}
            </>
          )}

          {s.screen === 'thanks' && (
            <div className="p101-thanks-wrap">
              <div>
                <div className="p101-thanks-check">✓</div>
                <h1 className="p101-thanks-title">{thanksTitle}</h1>
                <p className="p101-thanks-line">{t(content.thanks.line_template)}</p>
              </div>

              <div className="p101-address-card">
                <h2>{content.thanks.address_heading}</h2>
                <p className="p101-address-note">{content.thanks.address_note}</p>
                <div className="p101-address-form" data-clarity-mask="true">
                  <label>
                    <span className="p101-field-label">Address</span>
                    <textarea
                      rows={3} autoComplete="street-address" placeholder="Flat, building, street, area"
                      className="p101-textarea"
                      value={address.line}
                      onChange={(e) => setAddress((a) => ({ ...a, line: e.target.value }))}
                    />
                  </label>
                  <div className="p101-address-row">
                    <label className="p101-address-field">
                      <span className="p101-field-label">City</span>
                      <input
                        type="text" autoComplete="address-level2"
                        placeholder={branding.city || 'City'} className="p101-address-input"
                        value={address.city}
                        onChange={(e) => setAddress((a) => ({ ...a, city: e.target.value }))}
                      />
                    </label>
                    <label className="p101-address-field p101-address-field--pin">
                      <span className="p101-field-label">Pincode</span>
                      <input
                        type="text" inputMode="numeric" maxLength={6} autoComplete="postal-code"
                        placeholder="380015" className="p101-address-input"
                        value={address.pincode}
                        onChange={(e) => setAddress((a) => ({ ...a, pincode: e.target.value.replace(/\D/g, '').slice(0, 6) }))}
                      />
                    </label>
                  </div>
                  <button
                    type="button" className="p101-save-address-btn"
                    disabled={savingAddress}
                    onClick={onSaveAddress}
                  >
                    {s.addressSaved ? content.thanks.save_address_done : content.thanks.save_address_cta}
                  </button>
                </div>
              </div>

              {/* The WhatsApp / first-session CTAs deliberately do NOT appear
                  here. They live on the verification screen that follows, so
                  nobody heads off to WhatsApp before confirming the number
                  every joining link is about to be sent to. */}
              {/* QA affordance only. On a live funnel this invites a second
                  purchase straight after a successful one. */}
              {isPreview && (
                <button type="button" className="p101-restart-btn" onClick={onRestart}>Replay the funnel from the quiz</button>
              )}
            </div>
          )}

          {s.screen === 'verify' && (
            <div className="p101-thanks-wrap">
              {verifyClosed ? (
                <div>
                  <div className="p101-thanks-check">✓</div>
                  <h1 className="p101-thanks-title">{t(content.thanks.done_greeting)}</h1>
                  <p className="p101-thanks-line">{t(content.thanks.done_welcome)}</p>
                  <p className="p101-thanks-line">{t(content.thanks.done_body)}</p>
                  {/* The same sentence goes out as a WhatsApp message, where it
                      must be plain text — so the copy string stays plain and the
                      two links are markup here, as the design has them. */}
                  <p className="p101-thanks-line">
                    Meanwhile, you can{' '}
                    <a href={`tel:${supportPhoneDigits}`} className="p101-thanks-inline-link">call</a>
                    {' '}or{' '}
                    <a
                      href={`https://wa.me/${supportPhoneDigits.replace(/^\+/, '')}`}
                      target="_blank" rel="noopener noreferrer" className="p101-thanks-inline-link"
                    >WhatsApp</a>
                    {' '}us on {branding.support_phone} if you have any doubt.
                  </p>
                  <p className="p101-thanks-line">{t(content.thanks.done_signoff)}</p>
                </div>
              ) : (
                <div>
                  <div className="p101-thanks-check">💬</div>
                  <h1 className="p101-thanks-title">Confirm your WhatsApp number</h1>
                  <p className="p101-thanks-line">
                    Every class link and reminder goes here, so we check it before your first
                    session. Change it if this is not the right number.
                  </p>
                </div>
              )}

              {!verifyClosed && (
                <div className="p101-address-card">
                  <div className="p101-form" data-clarity-mask="true">
                    {!verify.sent ? (
                      <>
                        <PhoneField
                          countryCode={verify.countryCode}
                          phone={verify.phone}
                          onCountryChange={(code, clamped) => setVerify((v) => ({ ...v, countryCode: code, phone: clamped }))}
                          onPhoneChange={(digits) => setVerify((v) => ({ ...v, phone: digits }))}
                        />
                        {verify.error && <p className="p101-form-error" role="alert">{verify.error}</p>}
                        <button
                          type="button" className="p101-submit-btn"
                          disabled={verify.busy || !isValidNationalNumber(verify.countryCode, verify.phone)}
                          onClick={() => void onSendVerifyOtp()}
                        >
                          {verify.busy ? 'Sending…' : 'Send me a code'}
                        </button>
                      </>
                    ) : (
                      <>
                        <label>
                          <span className="p101-field-label">6-digit code</span>
                          <input
                            type="text" inputMode="numeric" maxLength={6} autoComplete="one-time-code"
                            className="p101-text-input" placeholder="123456"
                            value={verify.otp}
                            onChange={(e) => setVerify((v) => ({ ...v, otp: e.target.value.replace(/\D/g, '').slice(0, 6) }))}
                          />
                        </label>
                        <p className="p101-form-note">
                          Sent on WhatsApp to +{verify.countryCode} {verify.phone}. It expires in ten minutes.
                        </p>
                        {verify.error && <p className="p101-form-error" role="alert">{verify.error}</p>}
                        <button
                          type="button" className="p101-submit-btn"
                          disabled={verify.busy || verify.otp.length < 4}
                          onClick={() => void onConfirmVerifyOtp()}
                        >
                          {verify.busy ? 'Checking…' : 'Verify my number'}
                        </button>
                        <button
                          type="button" className="p101-back-link-btn"
                          disabled={verify.busy}
                          onClick={() => setVerify((v) => ({ ...v, sent: false, otp: '', error: null }))}
                        >
                          Change the number
                        </button>
                        <button
                          type="button" className="p101-back-link-btn"
                          disabled={verify.busy}
                          onClick={() => void onSendVerifyOtp()}
                        >
                          Resend the code
                        </button>
                      </>
                    )}
                  </div>
                </div>
              )}

              {/* No "Join the WhatsApp group" / "Start your first session"
                  buttons here. The only affordance is postponing, and it does
                  NOT navigate: it used to send the visitor back to the address
                  screen, which by then holds nothing but a spent "Address
                  saved" button — a dead end that read as a broken link. The
                  purchase is already complete, so postponing simply shows the
                  closing thank-you, and stays reversible. */}
              {!verifyClosed && (
                <div className="p101-cta-col">
                  <button
                    type="button" className="p101-back-link-btn"
                    onClick={() => setVerifySkipped(true)}
                  >
                    I'll do this later
                  </button>
                </div>
              )}
              {verifySkipped && !verifyDone && (
                <div className="p101-cta-col">
                  <button
                    type="button" className="p101-back-link-btn"
                    onClick={() => setVerifySkipped(false)}
                  >
                    Confirm my WhatsApp number
                  </button>
                </div>
              )}
            </div>
          )}

          {s.screen === 'checkout' && (
            <div style={{ paddingBottom: 120 }}>
              <div className="p101-checkout-topbar">
                <button type="button" className="p101-icon-btn" aria-label="Back to my plan" onClick={() => goScreen('plan')}>←</button>
                <span className="p101-checkout-title">Confirm and pay</span>
                <span className="p101-checkout-step">Step 2 of 2</span>
              </div>

              <section className="p101-checkout-paying">
                <div className="p101-offer-label">Paying today</div>
                <div className="p101-checkout-price-row">
                  <span className="p101-checkout-price">{formatINR(offer.first_period_amount)}</span>
                  <span className="p101-offer-price-sub">
                    {offer.recurring_interval === 'weekly' && offer.first_period_amount === offer.recurring_amount
                      ? 'for week 1, then every week'
                      : 'your first week, guided'}
                  </span>
                </div>
              </section>

              <section className="p101-order-card">
                {orderRows.map((r) => (
                  <div key={r.label} className="p101-order-row">
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div className="p101-order-label">{r.label}</div>
                      <div className="p101-order-sub">{r.sub}</div>
                    </div>
                    <div className="p101-order-value">{r.value}</div>
                  </div>
                ))}
              </section>

              <section className="p101-details-section">
                <h2>Your details</h2>
                <div className="p101-details-fields">
                  <label>
                    <span className="p101-field-label">Name</span>
                    <input
                      type="text" autoComplete="given-name" value={s.name}
                      onChange={(e) => patch({ name: e.target.value })}
                      placeholder="Your first name" className="p101-text-input"
                    />
                  </label>
                  <PhoneField
                    countryCode={s.countryCode}
                    phone={s.phone}
                    onCountryChange={(code, clamped) => patch({ countryCode: code, phone: clamped })}
                    onPhoneChange={(digits) => patch({ phone: digits })}
                  />
                </div>
              </section>

              <section className="p101-details-section">
                <h2>Your batch time</h2>
                <p className="p101-batch-note">Change it later by messaging us. All week runs at this time.</p>
                <div className="p101-batch-row" style={{ marginBottom: 0 }}>
                  {activeBatchOptions.map((b) => (
                    <button
                      key={b.id} type="button"
                      className={'p101-batch-btn' + (s.batchOptionId === b.id ? ' p101-batch-btn--selected' : '')}
                      onClick={() => patch({ batchOptionId: b.id })}
                    >
                      <span className="p101-batch-time">{bareBatchTime(b.label)}</span> <span className="p101-batch-tz">IST</span>
                    </button>
                  ))}
                </div>
              </section>

              <section style={{ padding: '24px 20px 0 20px' }}>
                <div className="p101-mandate-card">
                  <h2>How the UPI Autopay mandate works</h2>
                  <div className="p101-mandate-facts">
                    {mandateFacts.map((m) => (
                      <div key={m} className="p101-mandate-fact">
                        <span>·</span><span>{m}</span>
                      </div>
                    ))}
                  </div>
                </div>
                <button type="button" className="p101-consent-btn" onClick={() => patch({ consent: !s.consent })}>
                  <span className={'p101-consent-box' + (s.consent ? ' p101-consent-box--checked' : '')}>{s.consent ? '✓' : ''}</span>
                  <span className="p101-consent-text">{t(offer.consent_text)}</span>
                </button>
              </section>

              <section className="p101-pay-section">
                <button type="button" className={'p101-pay-btn' + (payReady ? ' p101-pay-btn--ready' : '')} onClick={onPay}>
                  {payReady ? primaryCta : 'Approve the mandate to continue'}
                </button>
                <p className="p101-pay-footnote">{t(offer.pay_footnote)}</p>
                <button type="button" className="p101-back-link-btn" onClick={() => goScreen('plan')}>Back to my plan</button>
              </section>
            </div>
          )}

          {s.screen === 'paying' && (
            <div className="p101-paying-wrap">
              {payStage !== 'failed' && (
                <div className="p101-paying-orb">
                  <div className="p101-paying-orb-outer" />
                  <div className="p101-paying-orb-dot" />
                </div>
              )}
              <div>
                <div className="p101-paying-title">{payCopy.title}</div>
                <p className="p101-paying-sub">{payCopy.body}</p>
              </div>
              {/* Restores agency during a long wait, and covers the case where
                  the handler never fired because the tab was backgrounded. */}
              {payCopy.showRecheck && (
                <button type="button" className="p101-submit-btn" onClick={() => void pollNow()}>
                  I've approved it — check again
                </button>
              )}
              {payCopy.showRetry && (
                <button type="button" className="p101-back-link-btn" onClick={() => void onPay()}>
                  Try again
                </button>
              )}
              {payCopy.showSupport && whatsappJoinUrl && (
                <a href={whatsappJoinUrl} target="_blank" rel="noopener noreferrer" className="p101-back-link-btn">
                  Message us on WhatsApp
                </a>
              )}
            </div>
          )}

          {s.exitOpen && (
            <div className="p101-exit-overlay">
              <div className="p101-exit-sheet">
                <h2>{content.exit_intent.heading}</h2>
                {content.exit_intent.body.map((para) => <p key={para}>{t(para)}</p>)}
                {/* With a demo configured, this SENDS it to their WhatsApp
                    rather than opening a chat for them to type in. Without
                    one it stays the original "message us" wa.me link, so a
                    funnel with no demo set up is never a dead button. */}
                {data.has_demo && onRequestDemo ? (
                  <>
                    {demo.sent ? (
                      <p className="p101-exit-demo-sent" role="status">
                        Sent to your WhatsApp. Watch the demo, then tap
                        &ldquo;Continue my plan&rdquo; in that message to come back here.
                      </p>
                    ) : (
                      <button
                        type="button" className="p101-exit-demo-link"
                        disabled={demo.sending}
                        onClick={() => void onBookDemo()}
                      >
                        {demo.sending ? 'Sending…' : content.exit_intent.cta}
                      </button>
                    )}
                    {demo.error && <p className="p101-form-error" role="alert">{demo.error}</p>}
                  </>
                ) : whatsappDemoUrl && (
                  <a
                    href={whatsappDemoUrl}
                    target="_blank" rel="noopener noreferrer" className="p101-exit-demo-link"
                    onClick={() => patch({ exitOpen: false })}
                  >
                    {content.exit_intent.cta}
                  </a>
                )}
                <button type="button" className="p101-exit-dismiss-btn" onClick={() => patch({ exitOpen: false })}>
                  {demo.sent ? 'Close' : content.exit_intent.dismiss}
                </button>
              </div>
            </div>
          )}

        </div>
      </div>
    </div>
  );
}
