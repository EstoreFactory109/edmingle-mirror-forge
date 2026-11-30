import {
    IFunnelBand,
    IFunnelBatchOption,
    IFunnelFaq,
    IFunnelModule,
    IFunnelQuizQuestion,
    IFunnelTestimonial,
    IFunnelWeekOneRow
} from "@/Types/Models.Types";

/**
 * The P101 funnel's default content.
 *
 * Every string here is transcribed VERBATIM from the original hardcoded
 * component (client/src/pages/p101/P101Funnel.tsx). That is deliberate and
 * load-bearing: it makes "render the seeded funnel and diff it against the old
 * page" a meaningful acceptance test for the template refactor. Reword nothing
 * while that comparison still matters.
 *
 * Money and dates are the exception — they are {{templates}} over the offer,
 * because they appeared as literals in four separate places (the offer block,
 * the order rows, the mandate facts and the FAQ) and drifted apart the moment
 * anyone edited one of them. Each template renders to a string identical to
 * today's literal, so templating them costs nothing in the diff.
 *
 * Prose numerals ("seven days") stay literal: {{first_period_days}} would
 * render "7", which would change the page. If the first period ever stops being
 * seven days, that one line needs a human edit — the offer editor shows the
 * interpolated result live, so it is visible rather than silent.
 */

// ---------------------------------------------------------------------------
// Quiz
// ---------------------------------------------------------------------------
/**
 * Option ids are stable slugs, and the behavioural flags replace the literal
 * string comparisons the old component did in three places
 * (`restrict === 'Yes, some restrictions'`, `partner === 'Yes' || 'Maybe'`).
 * Adding or rewording an option is now a data edit.
 */
export const SEED_QUIZ_QUESTIONS: IFunnelQuizQuestion[] = [
    {
        id: 'week',
        kind: 'name_date',
        intro: "Just being here shows how much you care about this pregnancy. Let's make the months ahead pain-free and happy.",
        title: "Let's start with the basics",
        subtitle: 'Your name and due date. We work out your week from there.',
        profile_field: 'current_pregnancy_week',
        required: true
    },
    {
        id: 'first_baby',
        kind: 'choice',
        title: 'Is this your first baby?',
        subtitle: '',
        options: [
            { id: 'first', label: 'First baby' },
            { id: 'second_plus', label: 'Second or more' }
        ],
        profile_field: null,
        required: true
    },
    {
        id: 'concern',
        kind: 'choice',
        title: "What's bothering you most right now?",
        subtitle: 'Pick the one that keeps coming back.',
        options: [
            { id: 'back_hip_pain', label: 'Back or hip pain' },
            { id: 'sleep', label: 'Trouble sleeping' },
            { id: 'delivery_anxiety', label: 'Anxiety about delivery' },
            { id: 'weight_diet', label: 'Weight and diet' },
            { id: 'general', label: 'Nothing specific, I just want proper guidance' }
        ],
        profile_field: null,
        required: true
    },
    {
        id: 'restriction',
        kind: 'choice',
        title: 'Has your doctor restricted exercise?',
        subtitle: 'This changes what we put in your plan.',
        options: [
            { id: 'none', label: 'No restrictions' },
            // The one flag that rewrites the whole plan: every yoga session is
            // swapped for its restricted_title across modules and week one.
            { id: 'some', label: 'Yes, some restrictions', restricts_exercise: true },
            { id: 'unsure', label: 'Not sure' }
        ],
        profile_field: 'medical_conditions',
        required: true
    },
    {
        id: 'partner',
        kind: 'choice',
        title: 'Will your husband join the labour preparation sessions?',
        subtitle: '',
        options: [
            { id: 'yes', label: 'Yes', includes_partner_seat: true },
            { id: 'maybe', label: 'Maybe', includes_partner_seat: true },
            { id: 'no', label: "He won't" }
        ],
        profile_field: null,
        required: true
    },
    // Must stay LAST: it is the registration boundary. The gate is expressed as
    // "the final question" rather than an index, so inserting a question above
    // this one cannot silently move where registration happens.
    {
        id: 'contact',
        kind: 'contact',
        title: "What's your WhatsApp number?",
        // {{name}} is always set by this point: the name_date question above is
        // required and always answered first, so this is never rendered with a
        // blank name.
        subtitle: "{{name}}, we'll WhatsApp you a daily reminder and link to join your class.",
        profile_field: null,
        required: true
    }
];

// ---------------------------------------------------------------------------
// Plan-page copy, keyed by the concern option the visitor picked
// ---------------------------------------------------------------------------
export const SEED_CONCERNS = [
    {
        option_id: 'back_hip_pain',
        headline: 'Your plan starts with the back and hip pain.',
        paragraph: 'Weeks 27 onward are when the pelvis takes most of the load. The first four sessions work on hip openers, side-lying support and the two positions that take pressure off the lower back at night.'
    },
    {
        option_id: 'sleep',
        headline: 'Your plan starts with the sleep.',
        paragraph: 'Broken sleep in the third trimester is usually positional, not permanent. The first week covers side-lying setups, a wind-down breathing sequence and what to do at 3am instead of scrolling.'
    },
    {
        option_id: 'delivery_anxiety',
        headline: 'Your plan starts with the fear of delivery.',
        paragraph: 'Most of that fear is unknowns. The first week walks you through what actually happens in each stage of labour, and teaches the breath you will use when it starts.'
    },
    {
        option_id: 'weight_diet',
        headline: 'Your plan starts with weight and diet.',
        paragraph: 'Not a diet chart. A week of practical Indian meal structure for the third trimester, plus the gentle movement that keeps weight gain steady without straining you.'
    },
    {
        option_id: 'general',
        headline: 'Your plan starts with the whole picture.',
        paragraph: 'A full week across the four things that matter now: safe movement, breath, what your body is doing this month, and how labour is going to go.'
    }
];

/** Appended to the concern paragraph when a picked option restricts exercise. */
export const SEED_RESTRICTION_NOTE =
    'Your doctor has restricted exercise, so every yoga session is replaced with meditation and information sessions.';

// ---------------------------------------------------------------------------
// Batch times, week one, modules, bands
// ---------------------------------------------------------------------------
/**
 * Fallback batch times, used only when the course has no batches with schedules.
 * The handoff notes flag these as assumptions, so a funnel generated from them
 * is marked batch_options_are_placeholder and warns on publish.
 */
export const SEED_BATCH_OPTIONS: IFunnelBatchOption[] = [
    { id: 'b_0630', label: '6:30 AM', start_time: '06:30', batch_id: null },
    { id: 'b_1000', label: '10:00 AM', start_time: '10:00', batch_id: null },
    { id: 'b_1800', label: '6:00 PM', start_time: '18:00', batch_id: null }
];

/**
 * The first week, one row per day. `fixed_start_time: null` means the row runs
 * at whichever batch time the visitor picked; the Saturday Q&A pins itself to
 * 17:00 regardless, which is exactly what the old hardcoded row did.
 */
export const SEED_WEEK_ONE_ROWS: IFunnelWeekOneRow[] = [
    { day_of_week: 1, session_title: 'Prenatal Yoga (Routine 1)', restricted_title: 'Guided meditation, seated', fixed_start_time: null, duration_minutes: 45, mode: 'live', note: '' },
    { day_of_week: 2, session_title: 'Garbhsanskar Meditation', restricted_title: '', fixed_start_time: null, duration_minutes: 30, mode: 'live', note: '' },
    { day_of_week: 3, session_title: 'Prenatal Yoga (Routine 2)', restricted_title: 'Breathing and relaxation practice', fixed_start_time: null, duration_minutes: 45, mode: 'live', note: '' },
    { day_of_week: 4, session_title: 'Pregnancy Awareness Session', restricted_title: '', fixed_start_time: null, duration_minutes: 40, mode: 'live', note: '' },
    { day_of_week: 5, session_title: 'Prenatal Yoga (Routine 3)', restricted_title: 'Pregnancy awareness: safe movement', fixed_start_time: null, duration_minutes: 45, mode: 'live', note: '' },
    { day_of_week: 6, session_title: "Live Q&A with Rita ma'am", restricted_title: '', fixed_start_time: '17:00', duration_minutes: 45, mode: 'live', note: '' },
    { day_of_week: 0, session_title: 'No guided session', restricted_title: '', fixed_start_time: null, duration_minutes: null, mode: 'none', note: 'Recorded practice stays open all day' }
];

/**
 * Module pool. `restricted_title` carries what the old RESTRICT_SWAP map used to
 * look up by exact title string — the substitution now travels with the module,
 * so rewording a title can no longer silently disable it.
 */
export const SEED_MODULES: IFunnelModule[] = [
    { id: 'yoga_r1_r2', title: 'Prenatal Yoga, Routines 1 and 2', restricted_title: 'Guided relaxation and breath work, twice weekly', source_material_id: null },
    { id: 'garbh_weekly', title: 'Garbhsanskar meditation, weekly', restricted_title: '', source_material_id: null },
    { id: 'aware_nutrition', title: 'Awareness: nutrition, tests, warning signs', restricted_title: '', source_material_id: null },
    { id: 'yoga_r2_r3', title: 'Prenatal Yoga, Routines 2 and 3', restricted_title: 'Guided relaxation and breath work', source_material_id: null },
    { id: 'breath_endurance', title: 'Breathing techniques for endurance', restricted_title: '', source_material_id: null },
    { id: 'aware_growth', title: "Awareness: baby's growth and movement counts", restricted_title: '', source_material_id: null },
    { id: 'yoga_r3_pelvis', title: 'Prenatal Yoga, Routine 3, pelvis focus', restricted_title: 'Seated meditation and pelvic awareness', source_material_id: null },
    { id: 'labour_prep_1', title: 'Labour preparation, part one', restricted_title: '', source_material_id: null },
    { id: 'garbh_twice', title: 'Garbhsanskar meditation, twice weekly', restricted_title: '', source_material_id: null },
    { id: 'labour_prep_2', title: 'Labour preparation, part two', restricted_title: '', source_material_id: null },
    { id: 'positions_breath', title: 'Positions and breath for each stage', restricted_title: '', source_material_id: null },
    { id: 'newborn_care', title: 'Newborn care and first-latch basics', restricted_title: '', source_material_id: null }
];

/**
 * Phases, not calendar months.
 *
 * The renderer walks 4-week windows forward from the visitor's current week and
 * looks up the band whose range contains each window's END week — which is what
 * the old `if (end <= 28 / 32 / 36 / else)` ladder computed. Storing ranges makes
 * that lookup explicit instead of a chain of magic numbers.
 */
export const SEED_BANDS: IFunnelBand[] = [
    { id: 'phase_strength', from_week: 1, to_week: 28, focus: 'Strength and steady weight', module_ids: ['yoga_r1_r2', 'garbh_weekly', 'aware_nutrition'] },
    { id: 'phase_stamina', from_week: 29, to_week: 32, focus: 'Stamina and swelling', module_ids: ['yoga_r2_r3', 'breath_endurance', 'aware_growth'] },
    { id: 'phase_pelvis', from_week: 33, to_week: 36, focus: 'Pelvis and pain relief', module_ids: ['yoga_r3_pelvis', 'labour_prep_1', 'garbh_twice'] },
    { id: 'phase_labour', from_week: 37, to_week: 40, focus: 'Ready for labour', module_ids: ['labour_prep_2', 'positions_breath', 'newborn_care'] }
];

// ---------------------------------------------------------------------------
// Social proof and FAQ
// ---------------------------------------------------------------------------
/**
 * Real Google-review quotes, but with no city/week attached and no source model
 * behind them, so they are flagged as seed content. publish-funnel warns while
 * is_seed is still set, which is what stops invented-looking reviews reaching a
 * live page unnoticed.
 */
export const SEED_TESTIMONIALS: IFunnelTestimonial[] = [
    { id: 't1', quote: 'The yoga and meditation sessions were a game changer for my pregnancy. Joining was the best decision I made.', name: 'Priya Mehta', meta: 'Verified Google review', is_seed: true },
    { id: 't2', quote: 'These classes helped me stay fit and calm throughout. I felt prepared and supported every step of the way.', name: 'Neha Shah', meta: 'Verified Google review', is_seed: true },
    { id: 't3', quote: 'I felt confident and ready for labour, and the postnatal support was just as good.', name: 'Anjali Verma', meta: 'Verified Google review', is_seed: true }
];

/** Prices here are templates: the FAQ is the copy most likely to drift. */
export const SEED_FAQ: IFunnelFaq[] = [
    {
        id: 'f_live',
        question: "What if I can't attend a guided class?",
        answer: 'The joining link stays active for 3 days after each session, so you can watch it whenever you\'re free.'
    },
    {
        id: 'f_cancel',
        question: 'How do I cancel?',
        answer: 'From the UPI app that approved the mandate, in two taps, at any time. You can also send one WhatsApp message to us and we cancel it for you.'
    },
    {
        id: 'f_safe',
        question: 'Is this safe with my condition?',
        answer: "Tell us the condition when you join. If your doctor has restricted exercise, we replace the yoga sessions with meditation and information sessions across your whole plan. High-risk pregnancies are taken only with your doctor's note."
    },
    {
        id: 'f_refund',
        question: 'Will my {{first_amount}} be refunded?',
        answer: 'No, the {{first_amount}} buys the one-week guided class outright and is not refunded. The printed guide is included only with the {{recurring_amount}} {{period_adj}} plan, not the one-week class. That plan can be cancelled before day {{first_debit_day}} and then nothing further is charged.'
    }
];

// ---------------------------------------------------------------------------
// Offer copy
// ---------------------------------------------------------------------------
/** A weekly plan whose first charge equals its weekly charge: "₹99 a week", not "₹99 for a trial". */
export function isSameAmountWeekly(interval: unknown, firstPaise: unknown, recurringPaise: unknown): boolean {
    return interval === 'weekly' && Number(firstPaise) > 0 && Number(firstPaise) === Number(recurringPaise);
}

export const SEED_OFFER_COPY = {
    offer_label: 'Your first week',
    first_period_label: 'for {{first_period_days}} days, guided',
    /**
     * The transparency line. The design brief makes its prominence a hard
     * requirement — body size, body colour, never shrunk, greyed out or
     * collapsed — so treat rewording it as a commercial decision, not copy work.
     */
    disclosure: 'Then {{recurring_amount}}{{per_period}} from day {{first_debit_day}}. Cancel anytime from your UPI app. We remind you before every debit.',
    includes: [
        'Five sessions, Monday to Friday, in your batch time',
        "Saturday Q&A with Rita ma'am"
    ],
    // The printed guide is NOT part of the {{first_amount}} week — it ships
    // with the first recurring charge. Keeping it out of `includes` and off its
    // own order row (rather than a separate "Included" line) is what stops the
    // week from silently promising a physical product it does not deliver.
    order_rows: [
        { label: 'P101 first week, guided', sub: '5 sessions, Monday to Friday, plus Saturday Q&A', value: '{{first_amount}}' },
        { label: 'Then {{recurring_amount}} a {{period}}', sub: 'First debit on {{start_date}}, includes the printed guide, cancel any time before it', value: '{{recurring_amount}}' },
        { label: 'Due today', sub: 'One-time, via UPI', value: '{{first_amount}}' }
    ],
    mandate_facts: [
        // "seven" stays a numeral in words on purpose — see the file header.
        'Nothing is debited for seven days.',
        'On {{start_date}}, {{recurring_amount}} is debited and then every {{period}}.',
        'We send a WhatsApp reminder before every debit.',
        'Cancel in two taps in your UPI app, or send us one message.'
    ],
    cta_primary: 'Start my week for {{first_amount}}',
    cta_sticky_title: '{{first_amount}} for your first week',
    cta_sticky_sub: 'then {{recurring_amount}}{{per_period}}, cancel anytime',
    cta_sticky_button: 'Start',
    // No mandate limit here on purpose: the ceiling is an account-level
    // Razorpay setting this page cannot guarantee, and consent_text below is
    // where the customer actually agrees to it.
    footnote: 'UPI Autopay via Razorpay. The {{first_amount}} buys the week outright and is not refunded.',
    pay_footnote: 'You will be taken to Razorpay to approve the mandate in your UPI app. The {{first_amount}} buys the week outright and is not refunded.',
    consent_text: 'I approve a UPI Autopay mandate of up to {{mandate_max}} a {{period}}, starting {{start_date}}. I can cancel it any time from my UPI app.',
    partner_bonus_text: 'A partner seat in the labour-preparation sessions is included, so your husband joins on the same link.'
};

/**
 * Price wording for a weekly plan where today's charge equals the weekly
 * charge (₹99 today, ₹99 every week). Only the price lines differ from
 * SEED_OFFER_COPY: the aim is that nobody reads the ₹99 as a one-off trial.
 * Everything else (printed guide, includes, consent) is deliberately the same.
 */
export const SEED_WEEKLY_PRICE_COPY = {
    offer_label: 'Week 1 of your weekly plan',
    first_period_label: 'a week, guided',
    disclosure: "Today's {{first_amount}} covers week 1. Then {{recurring_amount}} every week from day {{first_debit_day}} until you cancel. Cancel anytime from your UPI app. We remind you before every debit.",
    cta_primary: 'Start for {{first_amount}} a week',
    cta_sticky_title: '{{first_amount}} a week',
    cta_sticky_sub: 'renews every week, cancel anytime',
    footnote: "UPI Autopay via Razorpay. Today's {{first_amount}} buys week 1 outright and is not refunded. Each later week renews at {{recurring_amount}} until you cancel.",
    pay_footnote: "You will be taken to Razorpay to approve the mandate in your UPI app. Today's {{first_amount}} buys week 1 outright and is not refunded. Each later week renews at {{recurring_amount}} until you cancel.",
    order_row_0_label: 'P101 week 1, guided',
    order_row_1_label: 'Then {{recurring_amount}} every week',
    order_row_1_sub: 'First debit on {{start_date}}, then every 7 days until you cancel. Includes the printed guide, cancel any time before it',
    mandate_fact_0: "Today's payment covers week 1. Nothing more is debited for seven days."
};

export const SEED_WEEKLY_PRICE_FAQ: IFunnelFaq = {
    id: 'f_price',
    question: 'Is the {{first_amount}} only a trial?',
    answer: 'No. {{first_amount}} is charged every week until you cancel. Today\'s payment covers week 1, and the next one is on day {{first_debit_day}}. Cancel anytime from your UPI app.'
};

/** SEED_OFFER_COPY with the weekly price wording applied. */
export function weeklyOfferCopy() {
    const w = SEED_WEEKLY_PRICE_COPY;
    return {
        ...SEED_OFFER_COPY,
        offer_label: w.offer_label,
        first_period_label: w.first_period_label,
        disclosure: w.disclosure,
        cta_primary: w.cta_primary,
        cta_sticky_title: w.cta_sticky_title,
        cta_sticky_sub: w.cta_sticky_sub,
        footnote: w.footnote,
        pay_footnote: w.pay_footnote,
        order_rows: SEED_OFFER_COPY.order_rows.map((r, i) =>
            i === 0 ? { ...r, label: w.order_row_0_label }
            : i === 1 ? { ...r, label: w.order_row_1_label, sub: w.order_row_1_sub }
            : { ...r }),
        mandate_facts: SEED_OFFER_COPY.mandate_facts.map((f, i) => (i === 0 ? w.mandate_fact_0 : f))
    };
}

// ---------------------------------------------------------------------------
// Everything else on the page
// ---------------------------------------------------------------------------
export const SEED_CONTENT_COPY = {
    hero: {
        greeting_template: '{{name}}, your plan is ready',
        greeting_anonymous: 'Your plan is ready',
        week_heading_template: 'You are in week {{week}}',
        due_line_template: '{{remaining}} weeks until your due date.',
        due_line_done: 'Your due date is here.',
        total_weeks: 40
    },
    quiz: {
        step_label_template: 'Step {{n}} of {{total}}',
        build_lines: ['Reading your answers', 'Mapping your remaining weeks', 'Selecting your modules'],
        submit_cta: 'See my plan',
        continue_cta: 'Continue',
        form_note: 'A daily WhatsApp reminder with the link to join your class. No other messages.',
        welcome_text: 'Welcome to {{org_name}}',
        name_label: 'First name',
        name_placeholder: 'Ananya',
        last_name_label: 'Last name',
        last_name_placeholder: 'Shah',
        due_date_label: 'Expected due date',
        week_unit_label: 'weeks pregnant',
        phone_label: 'WhatsApp number',
        phone_placeholder: '98765 43210',
        show_due_date: true
    },
    week_one: {
        heading: 'What happens in your first week',
        note: 'Pick the batch time that suits you. The same time holds all week.',
        note_restricted: 'Your batch time, six guided sessions, no yoga. Meditation and information sessions instead.'
    },
    band_labels: {
        section_heading: 'Your remaining weeks',
        swipe_hint: 'swipe →',
        first_tag: 'Starts this week',
        nth_tag_template: 'Month {{n}}',
        count_template: '{{count}} modules · tap to open',
        first_tone_var: '--p101-primary',
        nth_tone_var: '--p101-muted-2'
    },
    testimonials_heading: 'Mothers who did this week',
    faq_heading: 'Questions mothers ask',
    thanks: {
        title_template: '{{name}}, your week starts tomorrow',
        line_template: '{{first_amount}} received. Your batch is {{batch_time}} IST. The joining link is on WhatsApp within ten minutes.',
        address_heading: 'Where should the book go?',
        address_note: 'The printed prenatal guide is couriered within four working days.',
        cta_whatsapp: 'Join the WhatsApp group',
        cta_app: 'Start your first session now',
        save_address_cta: 'Save my address',
        save_address_done: 'Address saved',
        // The final screen, once the WhatsApp number is verified. The same
        // words go out as a WhatsApp message, so edit them together or the
        // page and the message start disagreeing.
        done_greeting: 'Hello {{name}},',
        done_welcome: 'Welcome to {{org_name}}.',
        done_body: 'Thank you for enrolling for the 1st week. We have saved all your details. You will start getting class links from tomorrow, as per your batch timing.',
        done_help: 'Meanwhile, you can call or WhatsApp us on {{support_phone}} if you have any doubt.',
        done_signoff: 'See you tomorrow.'
    },
    exit_intent: {
        enabled: true,
        heading: 'Not ready to pay yet?',
        body: [
            'Sit in on one guided class first, free. You watch, you try what feels comfortable, you decide after.',
            "Rita ma'am takes the demo herself. Nothing is charged and no card is needed."
        ],
        cta: 'Book my free demo class',
        dismiss: 'No thanks, back to my plan'
    }
};

/**
 * The printed-guide photograph. Shipped EMPTY: the old page rendered a labelled
 * "Photograph placeholder" block, and an empty assets slot reproduces that as a
 * proper empty state instead of a broken image. Publishing warns while it is
 * unset, since the order rows promise a physical product.
 */
export const SEED_BOOK_CAPTION =
    'Included with the {{recurring_amount}} {{period_adj}} plan, not the {{first_amount}} first week. Couriered to your address once you continue.';

export const SEED_TRAINER_VIDEO_CAPTION = '40 seconds from Rita ma\'am';

/**
 * Fallback trainer, used whenever a course has no trainer assigned.
 *
 * Rita is the face of every P101 course, not a property of any one of them —
 * the design shows her photo, bio and intro video unconditionally, never
 * gated on course.trainers[]. Without this fallback, a course with no trainer
 * assigned (the common case) silently loses the entire block, video included.
 *
 * `photo_url` stays empty on purpose: the template already falls back to the
 * bundled rita.avif when it is, so this defers to that image rather than
 * duplicating its path here.
 */
export const SEED_TRAINER = {
    name: 'Rita Singha',
    bio: 'Prenatal yoga educator and founder. 15 years teaching, more than 5,000 mothers supported. She takes the guided sessions herself.',
    photo_url: '',
    video_url: 'https://www.youtube.com/watch?v=G23bsrNRxR4',
    video_embed_id: 'G23bsrNRxR4',
    video_caption: SEED_TRAINER_VIDEO_CAPTION
};
