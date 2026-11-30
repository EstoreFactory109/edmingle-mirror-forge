import { env } from "@/config/configurations";
import {
    IFunnelQuizOption,
    IFunnelQuizQuestion,
    IFunnelBand,
    IFunnelBatchOption,
    IFunnelModule,
    IFunnelWeekOneRow
} from "@/Types/Models.Types";
import {
    SEED_BANDS,
    SEED_BATCH_OPTIONS,
    SEED_BOOK_CAPTION,
    SEED_CONCERNS,
    SEED_CONTENT_COPY,
    SEED_FAQ,
    SEED_WEEKLY_PRICE_FAQ,
    isSameAmountWeekly,
    weeklyOfferCopy,
    SEED_MODULES,
    SEED_OFFER_COPY,
    SEED_QUIZ_QUESTIONS,
    SEED_RESTRICTION_NOTE,
    SEED_TESTIMONIALS,
    SEED_TRAINER,
    SEED_TRAINER_VIDEO_CAPTION,
    SEED_WEEK_ONE_ROWS
} from "./funnelSeed";
import { slugify } from "./funnelSlug";
import { normalizeBillingInterval } from "@/services/Payments/billingInterval";

/**
 * Pure derivation: Course-shaped input in, Funnel-shaped content out.
 *
 * Nothing here touches Mongoose or the network — the raw reads live in
 * funnelSource.repository.ts — so every rule below is unit-testable with plain
 * objects. That matters most for resolveRecurringPaise, which decides what a
 * customer's card gets charged every month.
 */

// ---------------------------------------------------------------------------
// Price resolution
// ---------------------------------------------------------------------------
export type RecurringSource = 'funnel_override' | 'course_recurring_price_id' | 'course_monthly_tier';
export type RecurringResult =
    | { ok: true; paise: number; source: RecurringSource; priceId: string | null }
    | { ok: false; code: 'NO_MONTHLY_PRICE' | 'AMBIGUOUS_MONTHLY_PRICE' };

export interface PriceTierInput {
    _id?: unknown;
    duration?: number;
    durationType?: string;
    amount?: number;
}

/**
 * Which number becomes the monthly recurring charge.
 *
 * course.price[] cannot express "bill this one monthly": a 12-month one-time
 * tier and a 1-month recurring tier are structurally identical. So this resolves
 * through explicit markers and REFUSES rather than guessing.
 *
 * Two non-obvious rules, both deliberate:
 *
 *   - Never price[0]. The admin pricing UI lets tiers be reordered, so keying on
 *     position means a drag-and-drop silently changes what every live funnel
 *     charges, forever.
 *   - Never derive a monthly figure from a longer tier (a 12-month price / 12).
 *     That mints a number nobody approved and that contradicts the funnel's own
 *     printed copy. A funnel that visibly cannot sell is far better than one that
 *     charges a made-up amount.
 */
export function resolveRecurringPaise(
    course: { price?: PriceTierInput[]; recurring_price_id?: unknown },
    overridePaise?: number | null
): RecurringResult {
    if (typeof overridePaise === 'number' && overridePaise > 0) {
        return { ok: true, paise: Math.round(overridePaise), source: 'funnel_override', priceId: null };
    }

    const tiers = Array.isArray(course?.price) ? course.price : [];

    // An explicit admin marker on the course wins over any inference.
    if (course?.recurring_price_id) {
        const wanted = String(course.recurring_price_id);
        const tier = tiers.find((t) => String(t?._id ?? '') === wanted);
        if (tier && Number(tier.amount) > 0) {
            return {
                ok: true,
                paise: Math.round(Number(tier.amount) * 100),
                source: 'course_recurring_price_id',
                priceId: wanted
            };
        }
    }

    const oneMonth = tiers.filter(
        (t) => t?.durationType === 'monthly' && Number(t?.duration) === 1 && Number(t?.amount) > 0
    );
    if (oneMonth.length === 1) {
        return {
            ok: true,
            paise: Math.round(Number(oneMonth[0].amount) * 100),
            source: 'course_monthly_tier',
            priceId: oneMonth[0]?._id ? String(oneMonth[0]._id) : null
        };
    }
    // Two tiers both claiming to be the monthly price is not something to pick a
    // winner from — the admin has to say which one.
    if (oneMonth.length > 1) return { ok: false, code: 'AMBIGUOUS_MONTHLY_PRICE' };

    return { ok: false, code: 'NO_MONTHLY_PRICE' };
}

// ---------------------------------------------------------------------------
// Time helpers
// ---------------------------------------------------------------------------
/** "06:30" -> "6:30 AM". Matches the labels the original page hardcoded. */
export function to12h(hhmm: string): string {
    const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(hhmm || '');
    if (!m) return hhmm || '';
    const h24 = Number(m[1]);
    const suffix = h24 < 12 ? 'AM' : 'PM';
    const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
    return `${h12}:${m[2]} ${suffix}`;
}

/** Minutes between two "HH:MM" times; null when either is unparseable. */
export function durationMinutes(start: string, end: string): number | null {
    const parse = (v: string) => {
        const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(v || '');
        return m ? Number(m[1]) * 60 + Number(m[2]) : null;
    };
    const a = parse(start);
    const b = parse(end);
    if (a === null || b === null || b <= a) return null;
    return b - a;
}

// ---------------------------------------------------------------------------
// Batch options
// ---------------------------------------------------------------------------
export interface BatchScheduleInput {
    _id?: unknown;
    day_of_week?: number;
    start_time?: string;
    end_time?: string;
}
export interface BatchInput {
    _id?: unknown;
    title?: string;
    start_date?: Date | string | null;
    schedule?: BatchScheduleInput[];
}

/**
 * Distinct start times across the course's batches become the visitor's choice
 * of slot.
 *
 * Every slot is offered, deliberately uncapped. An earlier version kept only the
 * first four by clock time, which on a course running 1:30 AM to 11:30 PM
 * advertised three overnight slots and hid every daytime and evening class — a
 * visitor who wanted 6 PM saw no option and had no way to know one existed. The
 * picker is a wrapping grid, so the count drives its height rather than
 * overflowing a row.
 *
 * Each option keeps the batch it first came from, which is what lets the billing
 * flow auto-join a real batch after payment instead of matching on a display
 * string.
 */
export function deriveBatchOptions(batches: BatchInput[]): {
    options: IFunnelBatchOption[];
    isPlaceholder: boolean;
} {
    const byTime = new Map<string, unknown>();

    for (const batch of batches || []) {
        for (const slot of batch?.schedule || []) {
            const t = slot?.start_time;
            if (!t || !/^([01]\d|2[0-3]):[0-5]\d$/.test(t)) continue;
            if (!byTime.has(t)) byTime.set(t, batch?._id ?? null);
        }
    }

    if (byTime.size === 0) {
        // No usable schedule data. Fall back to the seeded assumptions and say so,
        // so the admin UI and publish warnings can flag it rather than quietly
        // advertising class times that do not exist.
        return { options: SEED_BATCH_OPTIONS.map((o) => ({ ...o })), isPlaceholder: true };
    }

    const options = [...byTime.entries()]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([start_time, batchId]) => ({
            id: `b_${start_time.replace(':', '')}`,
            label: to12h(start_time),
            start_time,
            batch_id: (batchId ?? null) as IFunnelBatchOption['batch_id']
        }));

    return { options, isPlaceholder: false };
}

// ---------------------------------------------------------------------------
// Week one
// ---------------------------------------------------------------------------
/**
 * The first-week list, derived from the batch with the richest timetable.
 *
 * The {batch_id, day_of_week} unique index caps a batch at seven schedule rows,
 * so this is bounded and cheap. A slot at the funnel's modal batch time gets
 * fixed_start_time: null so it follows whatever the visitor picked; a slot at a
 * different time keeps its literal time, which is how a fixed weekend Q&A
 * expresses itself as data rather than as a special case in the renderer.
 *
 * Session titles come from the curriculum in order. There is no real mapping
 * from "material" to "the session on Wednesday", so this is presentation-level
 * sequencing, and it falls back to the seeded titles when the curriculum is
 * empty rather than rendering blank rows.
 */
export function deriveWeekOneRows(
    batches: BatchInput[],
    materialTitles: string[],
    modalStartTime: string | null
): IFunnelWeekOneRow[] {
    const richest = [...(batches || [])]
        .filter((b) => (b?.schedule?.length ?? 0) > 0)
        .sort((a, b) => {
            const bySlots = (b.schedule?.length ?? 0) - (a.schedule?.length ?? 0);
            if (bySlots !== 0) return bySlots;
            const aDate = a.start_date ? new Date(a.start_date).getTime() : Number.MAX_SAFE_INTEGER;
            const bDate = b.start_date ? new Date(b.start_date).getTime() : Number.MAX_SAFE_INTEGER;
            return aDate - bDate;
        })[0];

    if (!richest?.schedule?.length) return SEED_WEEK_ONE_ROWS.map((r) => ({ ...r }));

    const slots = [...richest.schedule]
        .filter((s) => typeof s?.day_of_week === 'number' && !!s?.start_time)
        .sort((a, b) => (a.day_of_week ?? 0) - (b.day_of_week ?? 0));

    const titles = materialTitles.filter(Boolean);

    return slots.map((slot, i) => {
        const seed = SEED_WEEK_ONE_ROWS.find((r) => r.day_of_week === slot.day_of_week);
        const title = titles[i] || seed?.session_title || 'Live session';
        return {
            day_of_week: slot.day_of_week as number,
            session_title: title,
            // Only carried over when the seeded title actually matched, so a
            // course-derived title never inherits an unrelated substitution.
            restricted_title: titles[i] ? '' : (seed?.restricted_title || ''),
            fixed_start_time: slot.start_time === modalStartTime ? null : (slot.start_time as string),
            duration_minutes: durationMinutes(slot.start_time as string, slot.end_time as string),
            mode: 'live' as const,
            note: ''
        };
    });
}

// ---------------------------------------------------------------------------
// Modules and bands
// ---------------------------------------------------------------------------
/** Short stable id for a derived module, from its title. */
function moduleIdFor(title: string, taken: Set<string>): string {
    const base = slugify(title).slice(0, 40) || 'module';
    let id = base;
    let n = 2;
    while (taken.has(id)) id = `${base}-${n++}`;
    taken.add(id);
    return id;
}

export interface MaterialInput {
    _id?: unknown;
    title?: string;
}

/**
 * Curriculum materials become the module pool, in curriculum order, then get
 * distributed across the phase bands.
 *
 * When the curriculum yields fewer modules than the bands need, the pool is
 * repeat-filled and modules_incomplete is set: a half-empty module strip on a
 * money page looks broken, and a flagged repeat is the lesser evil. Empty
 * curriculum falls back to the seeded twelve.
 */
export function deriveModulesAndBands(materials: MaterialInput[]): {
    modules: IFunnelModule[];
    bands: IFunnelBand[];
    incomplete: boolean;
} {
    const seen = new Set<string>();
    const taken = new Set<string>();
    const derived: IFunnelModule[] = [];

    for (const m of materials || []) {
        const title = (m?.title || '').trim();
        if (!title || seen.has(title.toLowerCase())) continue;
        seen.add(title.toLowerCase());
        derived.push({
            id: moduleIdFor(title, taken),
            title,
            restricted_title: '',
            source_material_id: (m?._id ?? null) as IFunnelModule['source_material_id']
        });
    }

    if (derived.length === 0) {
        return {
            modules: SEED_MODULES.map((m) => ({ ...m })),
            bands: SEED_BANDS.map((b) => ({ ...b, module_ids: [...b.module_ids] })),
            incomplete: false
        };
    }

    const perBand = 3;
    const needed = SEED_BANDS.length * perBand;
    const incomplete = derived.length < needed;

    const bands = SEED_BANDS.map((band, bandIndex) => ({
        ...band,
        module_ids: Array.from({ length: perBand }, (_, slot) => {
            const idx = bandIndex * perBand + slot;
            return derived[idx % derived.length].id;
        })
    }));

    return { modules: derived, bands, incomplete };
}

// ---------------------------------------------------------------------------
// Trainer
// ---------------------------------------------------------------------------
/**
 * YouTube id from any of the URL shapes the course model accepts. Returns "" for
 * anything unrecognised, and the renderer then hides the video block — a wrong
 * guess would embed the wrong video on a page we are buying traffic for.
 */
export function youtubeEmbedId(url: string): string {
    if (!url) return '';
    const patterns = [
        /[?&]v=([A-Za-z0-9_-]{11})/,
        /youtu\.be\/([A-Za-z0-9_-]{11})/,
        /youtube\.com\/embed\/([A-Za-z0-9_-]{11})/,
        /youtube\.com\/shorts\/([A-Za-z0-9_-]{11})/
    ];
    for (const re of patterns) {
        const m = re.exec(url);
        if (m) return m[1];
    }
    return '';
}

// ---------------------------------------------------------------------------
// Assembly
// ---------------------------------------------------------------------------
export interface GenerateInput {
    course: {
        _id: unknown;
        title?: string;
        intro_video_url?: string;
        price?: PriceTierInput[];
        recurring_price_id?: unknown;
    };
    batches: BatchInput[];
    materialTitles: string[];
    materials: MaterialInput[];
    trainer?: { _id?: unknown; first_name?: string; last_name?: string } | null;
    overrides?: {
        recurringAmountPaise?: number | null;
        /** 'weekly' for "₹99 every week"; anything else is monthly. */
        recurringInterval?: 'weekly' | 'monthly' | null;
        firstPeriodAmountPaise?: number | null;
        firstPeriodDays?: number | null;
        mandateMaxPaise?: number | null;
        name?: string | null;
        /** Webinar link for the exit-intent free demo. */
        demoVideoUrl?: string | null;
        /** Admin-authored choice questions. Name/date and contact stay system-owned. */
        customQuizQuestions?: CustomQuizQuestionInput[] | null;
        quizSettings?: QuizSettingsInput | null;
    };
}

export interface QuizSettingsInput {
    show_due_date?: boolean;
    welcome_text?: string;
    intro_text?: string;
    question_title?: string;
    question_subtitle?: string;
    name_label?: string;
    last_name_label?: string;
    due_date_label?: string;
    continue_cta?: string;
}

export interface CustomQuizQuestionInput {
    id?: string;
    title: string;
    subtitle?: string;
    options: Array<{
        id?: string;
        label: string;
    }>;
}

function copySeedQuestion(question: IFunnelQuizQuestion): IFunnelQuizQuestion {
    return {
        ...question,
        options: question.options?.map((option) => ({ ...option })),
        slider: question.slider ? { ...question.slider } : undefined
    };
}

/**
 * Builds the quiz boundary for a custom funnel. Admin-authored questions are
 * choice questions inserted between the required profile and contact steps;
 * the existing concern/restriction/partner logic remains available through
 * the option flags when a caller supplies them later.
 */
export function buildQuizQuestions(custom?: CustomQuizQuestionInput[] | null): IFunnelQuizQuestion[] {
    const seedNameDate = SEED_QUIZ_QUESTIONS.find((question) => question.kind === 'name_date');
    const seedContact = SEED_QUIZ_QUESTIONS.find((question) => question.kind === 'contact');
    if (!seedNameDate || !seedContact || !custom?.length) {
        return SEED_QUIZ_QUESTIONS.map(copySeedQuestion);
    }

    const usedQuestionIds = new Set(['week', 'contact']);
    const usedOptionIds = new Set<string>();
    const questions: IFunnelQuizQuestion[] = [copySeedQuestion(seedNameDate)];

    for (let questionIndex = 0; questionIndex < custom.length; questionIndex += 1) {
        const input = custom[questionIndex];
        const baseId = slugify(input.id?.trim() || input.title).slice(0, 50) || `question-${questionIndex + 1}`;
        let questionId = baseId;
        let suffix = 2;
        while (usedQuestionIds.has(questionId)) questionId = `${baseId}-${suffix++}`;
        usedQuestionIds.add(questionId);

        const options: IFunnelQuizOption[] = [];
        for (let optionIndex = 0; optionIndex < input.options.length; optionIndex += 1) {
            const option = input.options[optionIndex];
            const optionBaseId = slugify(option.id?.trim() || option.label).slice(0, 50) || `option-${optionIndex + 1}`;
            let optionId = optionBaseId;
            let optionSuffix = 2;
            while (usedOptionIds.has(optionId)) optionId = `${optionBaseId}-${optionSuffix++}`;
            usedOptionIds.add(optionId);
            options.push({ id: optionId, label: option.label.trim() });
        }

        questions.push({
            id: questionId,
            kind: 'choice',
            title: input.title.trim(),
            subtitle: input.subtitle?.trim() || '',
            options,
            profile_field: null,
            required: true
        });
    }

    questions.push(copySeedQuestion(seedContact));
    return questions;
}

/**
 * Mandate ceiling we display and store.
 *
 * The configured value governs whenever it can. Under the Razorpay
 * Subscriptions API there is no per-subscription max_amount — the real UPI
 * mandate ceiling is an account-level dashboard setting — so this number's job
 * is to MATCH that setting, because it is what the consent copy promises the
 * customer and what their UPI app will show them. Inflating it above the
 * configured value would make our copy disagree with both.
 *
 * The only case for overriding is a ceiling below the amount we intend to debit,
 * which is simply unfulfillable: the first recurring charge would be declined.
 * Then round up to a whole ₹1,000 (an odd figure reads as a bug in copy that is
 * quoted back to the customer) and let the caller warn — because it means the
 * account-level cap needs raising too, which no amount of code here can do.
 */
export function deriveMandateMaxPaise(recurringPaise: number, configuredPaise: number): number {
    if (configuredPaise >= recurringPaise) return configuredPaise;
    return Math.ceil(recurringPaise / 100000) * 100000;
}

/**
 * True when the configured ceiling cannot cover the recurring charge, so the
 * generated funnel promises a number the Razorpay account will not honour.
 */
export function mandateMaxNeedsAttention(recurringPaise: number, configuredPaise: number): boolean {
    return configuredPaise < recurringPaise;
}

/** Assembles the offer/branding/trainer/content payload for a new funnel. */
export function buildFunnelPayload(input: GenerateInput) {
    const { course, batches, materialTitles, materials, trainer, overrides } = input;

    const recurring = resolveRecurringPaise(course, overrides?.recurringAmountPaise);
    if (!recurring.ok) return { ok: false as const, code: recurring.code };

    const firstPeriodAmount = overrides?.firstPeriodAmountPaise ?? env.funnelFirstPeriodAmountPaise;
    const firstPeriodDays = overrides?.firstPeriodDays ?? env.funnelFirstPeriodDays;
    const recurringInterval = normalizeBillingInterval(overrides?.recurringInterval);
    // A weekly ₹99 mandate is shown as "up to ₹99 per week", not the ₹1,500
    // monthly ceiling: the consent text quotes this number at the customer.
    const mandateMax = overrides?.mandateMaxPaise
        ?? (recurringInterval === 'weekly'
            ? recurring.paise
            : deriveMandateMaxPaise(recurring.paise, env.funnelMandateMaxPaise));

    const { options: batchOptions, isPlaceholder } = deriveBatchOptions(batches);
    const modalStartTime = batchOptions[0]?.start_time ?? null;
    const weekOneRows = deriveWeekOneRows(batches, materialTitles, modalStartTime);
    const { modules, bands, incomplete } = deriveModulesAndBands(materials);

    const courseTitle = (course.title || 'Funnel').trim();
    const trainerName = [trainer?.first_name, trainer?.last_name].filter(Boolean).join(' ').trim();
    const embedId = youtubeEmbedId(course.intro_video_url || '');
    const quizSettings = overrides?.quizSettings;
    const quizQuestions = buildQuizQuestions(overrides?.customQuizQuestions);
    const firstQuestion = quizQuestions.find((question) => question.kind === 'name_date');
    if (firstQuestion) {
        if (quizSettings?.intro_text !== undefined) firstQuestion.intro = quizSettings.intro_text.trim();
        if (quizSettings?.question_title?.trim()) firstQuestion.title = quizSettings.question_title.trim();
        if (quizSettings?.question_subtitle !== undefined) firstQuestion.subtitle = quizSettings.question_subtitle.trim();
    }

    // "₹99 today, ₹99 every week" reads as a one-off trial under the standard
    // "first week" wording, so a same-amount weekly plan gets its own price lines.
    const weeklySamePrice = isSameAmountWeekly(recurringInterval, firstPeriodAmount, recurring.paise);
    const offerCopy = weeklySamePrice ? weeklyOfferCopy() : SEED_OFFER_COPY;

    return {
        ok: true as const,
        recurringSource: recurring.source,
        recurringPriceId: recurring.priceId,
        batchOptionsArePlaceholder: isPlaceholder,
        modulesIncomplete: incomplete,
        payload: {
            name: overrides?.name?.trim() || courseTitle,
            offer: {
                currency: 'INR' as const,
                first_period_amount: firstPeriodAmount,
                first_period_days: firstPeriodDays,
                first_period_label: offerCopy.first_period_label,
                first_period_refundable: false,
                recurring_amount: recurring.paise,
                recurring_interval: recurringInterval,
                mandate_max_amount: mandateMax,
                total_count: 120,
                auth_window_minutes: 30,
                grace_days: env.funnelGraceDays,
                source_price_id: recurring.priceId,
                plan_code: `${slugify(courseTitle).slice(0, 40)}_w1`,
                razorpay_plan_id: null,
                offer_label: offerCopy.offer_label,
                disclosure: offerCopy.disclosure,
                includes: [...offerCopy.includes],
                order_rows: offerCopy.order_rows.map((r) => ({ ...r })),
                mandate_facts: [...offerCopy.mandate_facts],
                cta_primary: offerCopy.cta_primary,
                cta_sticky_title: offerCopy.cta_sticky_title,
                cta_sticky_sub: offerCopy.cta_sticky_sub,
                cta_sticky_button: offerCopy.cta_sticky_button,
                footnote: offerCopy.footnote,
                pay_footnote: offerCopy.pay_footnote,
                consent_text: offerCopy.consent_text,
                partner_bonus_text: offerCopy.partner_bonus_text
            },
            theme: { vars: {} },
            branding: {
                org_name: env.funnelOrgName,
                logo_url: env.funnelLogoUrl,
                logo_alt: env.funnelLogoAlt,
                rating_line: env.funnelRatingLine,
                city: env.funnelCity,
                support_phone: env.funnelSupportPhone,
                whatsapp_number: env.funnelWhatsappNumber,
                whatsapp_join_text: `Hello ${env.funnelOrgName}, I have joined the first week.`,
                whatsapp_demo_text: `Hello ${env.funnelOrgName}, I would like to book the free demo class.`,
                footer_line: [env.funnelOrgName, env.funnelCity, env.funnelSupportPhone].filter(Boolean).join(' · '),
                app_url: env.funnelAppUrl,
                font_family: env.funnelFontFamily,
                page_title: weeklySamePrice
                    ? `${env.funnelOrgName} — {{first_amount}} a week`
                    : `${env.funnelOrgName} — {{first_amount}} for your first week`
            },
            // Rita is the face of every P101 course, not a property of any one
            // of them — the design shows her photo, bio and video
            // unconditionally. A course with no trainer assigned (the common
            // case) falls back to her rather than losing the whole block.
            trainer: trainerName
                ? {
                    profile_id: (trainer?._id ?? null) as never,
                    name: trainerName,
                    // Profile carries neither a bio nor a photo, so these are
                    // authored in the funnel editor rather than derived. No
                    // fallback video either: showing Rita's video under a
                    // named, different trainer would misattribute it.
                    bio: '',
                    photo_url: '',
                    video_url: course.intro_video_url || '',
                    video_embed_id: embedId,
                    video_caption: embedId ? SEED_TRAINER_VIDEO_CAPTION : ''
                }
                : { ...SEED_TRAINER },
            content: {
                hero: { ...SEED_CONTENT_COPY.hero },
                quiz: {
                    ...SEED_CONTENT_COPY.quiz,
                    questions: quizQuestions,
                    ...(quizSettings?.show_due_date !== undefined ? { show_due_date: quizSettings.show_due_date } : {}),
                    ...(quizSettings?.welcome_text !== undefined ? { welcome_text: quizSettings.welcome_text.trim() } : {}),
                    ...(quizSettings?.name_label !== undefined ? { name_label: quizSettings.name_label.trim() } : {}),
                    ...(quizSettings?.last_name_label !== undefined ? { last_name_label: quizSettings.last_name_label.trim() } : {}),
                    ...(quizSettings?.due_date_label !== undefined ? { due_date_label: quizSettings.due_date_label.trim() } : {}),
                    ...(quizSettings?.continue_cta !== undefined ? { continue_cta: quizSettings.continue_cta.trim() } : {})
                },
                concerns: SEED_CONCERNS.map((c) => ({ ...c })),
                concern_fallback_option_id: 'general',
                restriction_note: SEED_RESTRICTION_NOTE,
                batch_options: batchOptions,
                batch_options_are_placeholder: isPlaceholder,
                week_one: {
                    heading: SEED_CONTENT_COPY.week_one.heading,
                    note: SEED_CONTENT_COPY.week_one.note,
                    note_restricted: SEED_CONTENT_COPY.week_one.note_restricted,
                    rows: weekOneRows
                },
                modules,
                modules_incomplete: incomplete,
                bands,
                band_labels: { ...SEED_CONTENT_COPY.band_labels },
                testimonials: SEED_TESTIMONIALS.map((t) => ({ ...t })),
                testimonials_heading: SEED_CONTENT_COPY.testimonials_heading,
                faq: [...SEED_FAQ, ...(weeklySamePrice ? [SEED_WEEKLY_PRICE_FAQ] : [])].map((f) => ({ ...f })),
                faq_heading: SEED_CONTENT_COPY.faq_heading,
                // Intentionally empty: the original page rendered a labelled
                // placeholder block, and an empty slot reproduces that as a real
                // empty state. publish-funnel warns while it is unset.
                assets: [] as { id: string; slot: 'book_photo'; url: string; alt: string; caption: string }[],
                book_caption: SEED_BOOK_CAPTION,
                thanks: { ...SEED_CONTENT_COPY.thanks },
                exit_intent: { ...SEED_CONTENT_COPY.exit_intent, body: [...SEED_CONTENT_COPY.exit_intent.body] }
            }
        }
    };
}
