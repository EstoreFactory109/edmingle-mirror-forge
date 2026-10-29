/**
 * The public funnel payload — the contract between
 * `GET /api/funnel/public-funnel/:key` (see server toPublicFunnel) and the
 * funnel template.
 *
 * All amounts are INTEGER PAISE. Copy fields may contain {{templates}} and must
 * be run through the interpolate helper before display, never rendered raw.
 */

export interface FunnelQuizOption {
    id: string;
    label: string;
    /** Swaps every yoga module for its restricted_title across the whole plan. */
    restricts_exercise?: boolean;
    /** Surfaces the partner-seat line in the offer block. */
    includes_partner_seat?: boolean;
}

export interface FunnelQuizQuestion {
    id: string;
    kind: 'slider' | 'choice' | 'contact' | 'name_date';
    title: string;
    subtitle?: string;
    /** Large lead-in paragraph shown above the title. Only 'name_date' uses it. */
    intro?: string;
    options?: FunnelQuizOption[];
    slider?: {
        min: number;
        max: number;
        step: number;
        default: number;
        unit_label: string;
        min_label?: string;
        max_label?: string;
    };
    profile_field?: string | null;
    required: boolean;
}

export interface FunnelConcernCopy {
    option_id: string;
    headline: string;
    paragraph: string;
}

export interface FunnelModule {
    id: string;
    title: string;
    restricted_title?: string;
}

export interface FunnelWeekOneRow {
    /** 0 = Sunday. */
    day_of_week: number;
    session_title: string;
    restricted_title?: string;
    /** null = runs at whichever batch time the visitor picked. */
    fixed_start_time?: string | null;
    duration_minutes?: number | null;
    mode: 'live' | 'recorded' | 'none';
    note?: string;
}

export interface FunnelBand {
    id: string;
    from_week: number;
    to_week: number;
    focus: string;
    module_ids: string[];
}

export interface FunnelBatchOption {
    id: string;
    label: string;
    start_time: string;
    batch_id?: string | null;
}

export interface FunnelOffer {
    currency: 'INR';
    first_period_amount: number;
    first_period_days: number;
    first_period_label: string;
    first_period_refundable: boolean;
    recurring_amount: number;
    recurring_interval: 'daily' | 'weekly' | 'monthly';
    mandate_max_amount: number;
    offer_label: string;
    disclosure: string;
    includes: string[];
    order_rows: { label: string; sub: string; value: string }[];
    mandate_facts: string[];
    cta_primary: string;
    cta_sticky_title: string;
    cta_sticky_sub: string;
    cta_sticky_button: string;
    footnote: string;
    pay_footnote: string;
    consent_text: string;
    partner_bonus_text?: string;
}

export interface FunnelBranding {
    org_name: string;
    logo_url?: string;
    logo_alt: string;
    rating_line?: string;
    city?: string;
    support_phone?: string;
    whatsapp_number?: string;
    whatsapp_join_text?: string;
    whatsapp_demo_text?: string;
    footer_line?: string;
    app_url?: string;
    font_family?: string;
    page_title?: string;
}

export interface FunnelTrainer {
    name: string;
    bio?: string;
    photo_url?: string;
    /** Already extracted server-side; the client never parses a video URL. */
    video_embed_id?: string;
    video_caption?: string;
}

export interface FunnelTestimonial {
    id: string;
    quote: string;
    name: string;
    meta?: string;
    is_seed?: boolean;
}

export interface FunnelFaq {
    id: string;
    question: string;
    answer: string;
}

export interface FunnelAsset {
    id: string;
    slot: 'book_photo' | 'hero' | 'og';
    url: string;
    alt?: string;
    caption?: string;
}

export interface FunnelContent {
    hero: {
        greeting_template: string;
        greeting_anonymous: string;
        week_heading_template: string;
        due_line_template: string;
        due_line_done: string;
        total_weeks: number;
    };
    quiz: {
        questions: FunnelQuizQuestion[];
        step_label_template: string;
        build_lines: string[];
        submit_cta: string;
        continue_cta: string;
        form_note: string;
        name_label: string;
        name_placeholder: string;
        last_name_label: string;
        last_name_placeholder: string;
        due_date_label: string;
        week_unit_label: string;
      phone_label: string;
      phone_placeholder: string;
      show_due_date?: boolean;
    };
    concerns: FunnelConcernCopy[];
    concern_fallback_option_id: string;
    restriction_note: string;
    batch_options: FunnelBatchOption[];
    batch_options_are_placeholder: boolean;
    week_one: {
        heading: string;
        note: string;
        note_restricted: string;
        rows: FunnelWeekOneRow[];
    };
    modules: FunnelModule[];
    modules_incomplete: boolean;
    bands: FunnelBand[];
    band_labels: {
        section_heading: string;
        swipe_hint: string;
        first_tag: string;
        nth_tag_template: string;
        count_template: string;
        first_tone_var: string;
        nth_tone_var: string;
    };
    testimonials: FunnelTestimonial[];
    testimonials_heading: string;
    faq: FunnelFaq[];
    faq_heading: string;
    assets: FunnelAsset[];
    book_caption: string;
    thanks: {
        title_template: string;
        line_template: string;
        address_heading: string;
        address_note: string;
        cta_whatsapp: string;
        cta_app: string;
        save_address_cta: string;
        save_address_done: string;
        done_greeting: string;
        done_welcome: string;
        done_body: string;
        done_help: string;
        done_signoff: string;
    };
    exit_intent: {
        enabled: boolean;
        heading: string;
        body: string[];
        cta: string;
        dismiss: string;
    };
}

export interface FunnelViewer {
    is_authenticated: boolean;
    first_name?: string;
    already_enrolled?: boolean;
    /**
     * She already bought the trial week for this course — she cancelled the
     * mandate and came back. Nothing is due today; only the monthly plan is
     * being restarted. Resolved server-side by the same helper the checkout
     * uses, so the page cannot advertise a price the payment sheet contradicts.
     */
    trial_already_paid?: boolean;
    /**
     * ISO date the first debit of the restarted plan lands on — her ORIGINAL
     * debit date, not today + a fresh first period. Set with the flag above.
     */
    trial_first_debit_on?: string;
}

export interface FunnelLanguageOption {
    id: string;
    label: string;
    course_id: string;
    batch_options: FunnelBatchOption[];
}

export interface FunnelData {
    slug: string;
    template: 'p101_week1_v1';
    course_id: string;
    funnel_id: string;
    /** A free demo class can be requested from the exit-intent popup. */
    has_demo: boolean;
    offer: FunnelOffer;
    /** Overrides only; anything absent falls through to the stylesheet default. */
    theme: { vars: Record<string, string> };
    branding: FunnelBranding;
    language_options?: FunnelLanguageOption[];
    trainer: FunnelTrainer | null;
    content: FunnelContent;
    viewer: FunnelViewer;
}
