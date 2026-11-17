import { Model, model, Schema } from "mongoose";
import {
    IFunnel,
    IFunnelAsset,
    IFunnelBand,
    IFunnelBatchOption,
    IFunnelBranding,
    IFunnelConcernCopy,
    IFunnelFaq,
    IFunnelModule,
    IFunnelOffer,
    IFunnelQuizOption,
    IFunnelQuizQuestion,
    IFunnelTestimonial,
    IFunnelTrainer,
    IFunnelWeekOneRow
} from "@/Types/Models.Types";

/**
 * Marketing funnel: one public landing/quiz/checkout flow for one course.
 *
 * See the IFunnel doc comment in Types/Models.Types.ts for why this document is
 * a snapshot of the course rather than a live view of it.
 *
 * Two conventions worth knowing before editing:
 *
 *   - Every copy sub-schema is { _id: false }. These are arrays of pure content,
 *     and letting Mongoose mint an ObjectId per string would bloat the document
 *     and churn the diff on every save.
 *   - Money is INTEGER PAISE, always. Copy that mentions an amount stores a
 *     {{template}} instead of a formatted number, so the FAQ and the offer block
 *     cannot drift apart the way they did when both were hardcoded literals.
 */

const QuizOptionSchema: Schema<IFunnelQuizOption> = new Schema({
    // Stable slug. Referenced by concerns[].option_id and by stored answers, so
    // renaming a LABEL is safe while renaming an id orphans those references.
    id: { type: String, required: true, trim: true, maxLength: 60 },
    label: { type: String, required: true, trim: true, maxLength: 160 },
    restricts_exercise: { type: Boolean, default: false },
    includes_partner_seat: { type: Boolean, default: false }
}, { _id: false });

const QuizQuestionSchema: Schema<IFunnelQuizQuestion> = new Schema({
    id: { type: String, required: true, trim: true, maxLength: 60 },
    kind: { type: String, required: true, enum: ['slider', 'choice', 'contact', 'name_date'] },
    title: { type: String, required: true, trim: true, maxLength: 200 },
    subtitle: { type: String, default: "", maxLength: 300 },
    // Large lead-in paragraph shown above the title. Only 'name_date' uses it.
    intro: { type: String, default: "", maxLength: 400 },
    options: { type: [QuizOptionSchema], default: [] },
    slider: {
        type: new Schema({
            min: { type: Number, required: true },
            max: { type: Number, required: true },
            step: { type: Number, required: true, default: 1 },
            default: { type: Number, required: true },
            unit_label: { type: String, required: true, maxLength: 60 },
            min_label: { type: String, default: "", maxLength: 40 },
            max_label: { type: String, default: "", maxLength: 40 }
        }, { _id: false }),
        default: undefined
    },
    profile_field: { type: String, default: null },
    required: { type: Boolean, required: true, default: true }
}, { _id: false });

const ConcernCopySchema: Schema<IFunnelConcernCopy> = new Schema({
    option_id: { type: String, required: true, trim: true, maxLength: 60 },
    headline: { type: String, required: true, trim: true, maxLength: 200 },
    paragraph: { type: String, required: true, trim: true, maxLength: 1200 }
}, { _id: false });

const ModuleSchema: Schema<IFunnelModule> = new Schema({
    id: { type: String, required: true, trim: true, maxLength: 80 },
    title: { type: String, required: true, trim: true, maxLength: 200 },
    restricted_title: { type: String, default: "", maxLength: 200 },
    source_material_id: { type: Schema.Types.ObjectId, default: null }
}, { _id: false });

const WeekOneRowSchema: Schema<IFunnelWeekOneRow> = new Schema({
    day_of_week: { type: Number, required: true, min: 0, max: 6 },
    session_title: { type: String, required: true, trim: true, maxLength: 200 },
    restricted_title: { type: String, default: "", maxLength: 200 },
    // null = follow the batch time the visitor picked. A literal "HH:MM" pins the
    // row to a fixed slot regardless of their pick (e.g. a weekend Q&A).
    fixed_start_time: {
        type: String, default: null,
        validate: {
            validator: (v: string | null) => v === null || v === "" || /^([01]\d|2[0-3]):[0-5]\d$/.test(v),
            message: "fixed_start_time must be HH:MM (24-hour) or null"
        }
    },
    duration_minutes: { type: Number, default: null, min: 0, max: 600 },
    mode: { type: String, required: true, enum: ['live', 'recorded', 'none'], default: 'live' },
    note: { type: String, default: "", maxLength: 200 }
}, { _id: false });

const BandSchema: Schema<IFunnelBand> = new Schema({
    id: { type: String, required: true, trim: true, maxLength: 60 },
    from_week: { type: Number, required: true, min: 1, max: 60 },
    to_week: { type: Number, required: true, min: 1, max: 60 },
    focus: { type: String, required: true, trim: true, maxLength: 160 },
    module_ids: { type: [String], default: [] }
}, { _id: false });

const BatchOptionSchema: Schema<IFunnelBatchOption> = new Schema({
    id: { type: String, required: true, trim: true, maxLength: 60 },
    label: { type: String, required: true, trim: true, maxLength: 60 },
    start_time: {
        type: String, required: true,
        validate: {
            validator: (v: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(v),
            message: "start_time must be HH:MM (24-hour)"
        }
    },
    // null on placeholder options. The billing flow maps a picked option to a
    // real batch through this field, so a null here means no auto-join.
    batch_id: { type: Schema.Types.ObjectId, ref: "Batch", default: null }
}, { _id: false });

const LanguageOptionSchema = new Schema({
    id: { type: String, required: true, trim: true, maxLength: 40 },
    label: { type: String, required: true, trim: true, maxLength: 80 },
    course_id: { type: Schema.Types.ObjectId, required: true, ref: "Course" },
    batch_options: { type: [BatchOptionSchema], default: [] }
}, { _id: false });

const OrderRowSchema = new Schema({
    label: { type: String, required: true, maxLength: 160 },
    sub: { type: String, default: "", maxLength: 240 },
    value: { type: String, required: true, maxLength: 60 }
}, { _id: false });

const isIntegerPaise = {
    validator: Number.isInteger,
    message: "Amount must be an integer number of paise"
};

const OfferSchema: Schema<IFunnelOffer> = new Schema({
    currency: { type: String, required: true, enum: ['INR'], default: 'INR' },
    first_period_amount: { type: Number, required: true, min: 0, validate: isIntegerPaise },
    first_period_days: { type: Number, required: true, min: 1, max: 90, default: 7 },
    first_period_label: { type: String, required: true, maxLength: 120 },
    first_period_refundable: { type: Boolean, required: true, default: false },
    recurring_amount: { type: Number, required: true, min: 1, validate: isIntegerPaise },
    recurring_interval: { type: String, required: true, enum: ['daily', 'weekly', 'monthly'], default: 'monthly' },
    mandate_max_amount: { type: Number, required: true, min: 1, validate: isIntegerPaise },
    total_count: { type: Number, required: true, min: 1, max: 1200, default: 120 },
    auth_window_minutes: { type: Number, required: true, min: 5, max: 1440, default: 30 },
    grace_days: { type: Number, required: true, min: 0, max: 30, default: 3 },
    source_price_id: { type: Schema.Types.ObjectId, default: null },
    plan_code: { type: String, required: true, maxLength: 80 },
    razorpay_plan_id: { type: String, default: null },
    offer_label: { type: String, required: true, maxLength: 80 },
    disclosure: { type: String, required: true, maxLength: 400 },
    includes: { type: [String], default: [] },
    order_rows: { type: [OrderRowSchema], default: [] },
    mandate_facts: { type: [String], default: [] },
    cta_primary: { type: String, required: true, maxLength: 80 },
    cta_sticky_title: { type: String, required: true, maxLength: 80 },
    cta_sticky_sub: { type: String, required: true, maxLength: 120 },
    cta_sticky_button: { type: String, required: true, maxLength: 40 },
    footnote: { type: String, default: "", maxLength: 400 },
    pay_footnote: { type: String, default: "", maxLength: 400 },
    consent_text: { type: String, required: true, maxLength: 500 },
    partner_bonus_text: { type: String, default: "", maxLength: 400 }
}, { _id: false });

/**
 * A mandate ceiling below the amount we intend to debit is unfulfillable — the
 * first recurring charge would be declined. Refuse it here rather than
 * discovering it on day 8 of a live campaign.
 */
OfferSchema.pre('validate', function (next) {
    const offer = this as unknown as IFunnelOffer;
    if (offer.mandate_max_amount < offer.recurring_amount) {
        return next(new Error("mandate_max_amount must be greater than or equal to recurring_amount"));
    }
    next();
});

const BrandingSchema: Schema<IFunnelBranding> = new Schema({
    org_name: { type: String, required: true, maxLength: 120 },
    logo_url: { type: String, default: "", maxLength: 600 },
    logo_alt: { type: String, required: true, maxLength: 160 },
    rating_line: { type: String, default: "", maxLength: 80 },
    city: { type: String, default: "", maxLength: 80 },
    support_phone: { type: String, default: "", maxLength: 40 },
    // Digits only (country code, no '+'), so it can be dropped straight into a
    // wa.me / api.whatsapp.com URL without further cleaning.
    whatsapp_number: {
        type: String, default: "", maxLength: 20,
        validate: {
            validator: (v: string) => !v || /^\d{10,15}$/.test(v),
            message: "whatsapp_number must be digits only, including the country code"
        }
    },
    whatsapp_join_text: { type: String, default: "", maxLength: 300 },
    whatsapp_demo_text: { type: String, default: "", maxLength: 300 },
    footer_line: { type: String, default: "", maxLength: 200 },
    app_url: { type: String, default: "", maxLength: 600 },
    font_family: { type: String, default: "Figtree", maxLength: 80 },
    page_title: { type: String, default: "", maxLength: 200 }
}, { _id: false });

const TrainerSchema: Schema<IFunnelTrainer> = new Schema({
    profile_id: { type: Schema.Types.ObjectId, ref: "Profile", default: null },
    name: { type: String, required: true, maxLength: 120 },
    bio: { type: String, default: "", maxLength: 1000 },
    photo_url: { type: String, default: "", maxLength: 600 },
    video_url: { type: String, default: "", maxLength: 600 },
    // Extracted once at write time. The renderer must never parse a URL, so an
    // unparseable intro video simply hides the video block instead of producing
    // a broken iframe on a page we are paying to send traffic to.
    video_embed_id: { type: String, default: "", maxLength: 40 },
    video_caption: { type: String, default: "", maxLength: 160 }
}, { _id: false });

const TestimonialSchema: Schema<IFunnelTestimonial> = new Schema({
    id: { type: String, required: true, maxLength: 60 },
    quote: { type: String, required: true, maxLength: 800 },
    name: { type: String, required: true, maxLength: 120 },
    meta: { type: String, default: "", maxLength: 120 },
    // Seeded example content. publish-funnel warns while this is still true, so
    // nobody ships invented reviews to a live page by accident.
    is_seed: { type: Boolean, default: false }
}, { _id: false });

const FaqSchema: Schema<IFunnelFaq> = new Schema({
    id: { type: String, required: true, maxLength: 60 },
    question: { type: String, required: true, maxLength: 240 },
    answer: { type: String, required: true, maxLength: 1600 }
}, { _id: false });

const AssetSchema: Schema<IFunnelAsset> = new Schema({
    id: { type: String, required: true, maxLength: 60 },
    slot: { type: String, required: true, enum: ['book_photo', 'hero', 'og'] },
    url: { type: String, required: true, maxLength: 600 },
    alt: { type: String, default: "", maxLength: 240 },
    caption: { type: String, default: "", maxLength: 400 }
}, { _id: false });

const ContentSchema = new Schema({
    hero: {
        type: new Schema({
            greeting_template: { type: String, required: true, maxLength: 160 },
            greeting_anonymous: { type: String, required: true, maxLength: 160 },
            week_heading_template: { type: String, required: true, maxLength: 160 },
            due_line_template: { type: String, required: true, maxLength: 160 },
            due_line_done: { type: String, required: true, maxLength: 160 },
            total_weeks: { type: Number, required: true, min: 1, max: 60 }
        }, { _id: false }),
        required: true
    },
    quiz: {
        type: new Schema({
            questions: { type: [QuizQuestionSchema], required: true },
            step_label_template: { type: String, required: true, maxLength: 80 },
            build_lines: { type: [String], default: [] },
            submit_cta: { type: String, required: true, maxLength: 80 },
            continue_cta: { type: String, required: true, maxLength: 80 },
            form_note: { type: String, default: "", maxLength: 300 },
            // Optional greeting above the first question. Defaulted rather than
            // required so every funnel generated before it existed stays valid.
            welcome_text: { type: String, default: "", maxLength: 160 },
            name_label: { type: String, required: true, maxLength: 80 },
            name_placeholder: { type: String, default: "", maxLength: 80 },
            last_name_label: { type: String, default: "", maxLength: 80 },
            last_name_placeholder: { type: String, default: "", maxLength: 80 },
            due_date_label: { type: String, default: "", maxLength: 80 },
            week_unit_label: { type: String, default: "", maxLength: 80 },
            phone_label: { type: String, required: true, maxLength: 80 },
            phone_placeholder: { type: String, default: "", maxLength: 80 },
            show_due_date: { type: Boolean, default: true }
        }, { _id: false }),
        required: true
    },
    concerns: { type: [ConcernCopySchema], default: [] },
    // Used when the visitor's picked concern has no copy (e.g. an option was
    // deleted after they answered). Without it the money page's headline blanks.
    concern_fallback_option_id: { type: String, default: "", maxLength: 60 },
    restriction_note: { type: String, default: "", maxLength: 400 },
    batch_options: { type: [BatchOptionSchema], default: [] },
    batch_options_are_placeholder: { type: Boolean, default: false },
    week_one: {
        type: new Schema({
            heading: { type: String, required: true, maxLength: 160 },
            note: { type: String, default: "", maxLength: 300 },
            note_restricted: { type: String, default: "", maxLength: 300 },
            rows: { type: [WeekOneRowSchema], default: [] },
            // Defaulted, so every funnel generated before this existed keeps
            // its current auto-derived behaviour with no migration.
            rows_source: { type: String, enum: ['derived', 'manual'], default: 'derived' }
        }, { _id: false }),
        required: true
    },
    modules: { type: [ModuleSchema], default: [] },
    modules_incomplete: { type: Boolean, default: false },
    bands: { type: [BandSchema], default: [] },
    band_labels: {
        type: new Schema({
            section_heading: { type: String, required: true, maxLength: 120 },
            swipe_hint: { type: String, default: "", maxLength: 40 },
            first_tag: { type: String, required: true, maxLength: 60 },
            nth_tag_template: { type: String, required: true, maxLength: 60 },
            count_template: { type: String, required: true, maxLength: 80 },
            first_tone_var: { type: String, default: "--p101-primary", maxLength: 60 },
            nth_tone_var: { type: String, default: "--p101-muted-2", maxLength: 60 }
        }, { _id: false }),
        required: true
    },
    testimonials: { type: [TestimonialSchema], default: [] },
    testimonials_heading: { type: String, default: "", maxLength: 120 },
    faq: { type: [FaqSchema], default: [] },
    faq_heading: { type: String, default: "", maxLength: 120 },
    assets: { type: [AssetSchema], default: [] },
    book_caption: { type: String, default: "", maxLength: 400 },
    thanks: {
        type: new Schema({
            title_template: { type: String, required: true, maxLength: 200 },
            line_template: { type: String, required: true, maxLength: 400 },
            address_heading: { type: String, required: true, maxLength: 160 },
            address_note: { type: String, default: "", maxLength: 300 },
            cta_whatsapp: { type: String, required: true, maxLength: 80 },
            cta_app: { type: String, required: true, maxLength: 80 },
            save_address_cta: { type: String, required: true, maxLength: 80 },
            save_address_done: { type: String, required: true, maxLength: 80 },
            done_greeting: { type: String, default: "", maxLength: 120 },
            done_welcome: { type: String, default: "", maxLength: 160 },
            done_body: { type: String, default: "", maxLength: 600 },
            done_help: { type: String, default: "", maxLength: 400 },
            done_signoff: { type: String, default: "", maxLength: 120 }
        }, { _id: false }),
        required: true
    },
    exit_intent: {
        type: new Schema({
            enabled: { type: Boolean, default: true },
            heading: { type: String, required: true, maxLength: 160 },
            body: { type: [String], default: [] },
            cta: { type: String, required: true, maxLength: 80 },
            dismiss: { type: String, required: true, maxLength: 80 }
        }, { _id: false }),
        required: true
    }
}, { _id: false });

const THEME_VAR_KEY = /^--p101-[a-z0-9-]{1,40}$/;
const THEME_VAR_VALUE = /^(#[0-9a-fA-F]{3,8}|rgba?\([\d.,\s%]+\)|hsla?\([\d.,\s%deg]+\))$/;

const ThemeSchema = new Schema({
    /**
     * Overrides only — anything absent falls through to the stylesheet's
     * defaults. Both key and value are allowlisted because this map is rendered
     * into an inline style attribute, which makes an unvalidated value an
     * injection seam rather than merely a broken colour.
     */
    vars: {
        type: Map,
        of: String,
        default: {},
        validate: {
            validator: (m: Map<string, string>) =>
                [...(m?.entries() ?? [])].every(([k, v]) => THEME_VAR_KEY.test(k) && THEME_VAR_VALUE.test(v)),
            message: "Theme vars must use --p101-* keys with plain colour values"
        }
    }
}, { _id: false });

const funnelSchema: Schema<IFunnel> = new Schema({
    course_id: { type: Schema.Types.ObjectId, required: true, ref: "Course" },
    slug: {
        type: String,
        required: true,
        unique: true,
        trim: true,
        lowercase: true,
        minLength: 3,
        maxLength: 60,
        match: [/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Slug must be lowercase alphanumeric with single hyphens"]
    },
    previous_slugs: { type: [String], default: [] },
    share_token: { type: String, required: true, unique: true },
    template: { type: String, required: true, enum: ['p101_week1_v1'], default: 'p101_week1_v1' },
    /**
     * Webinar link for the free demo class offered in the exit-intent popup.
     *
     * Deliberately NOT exposed by toPublicFunnel: the public payload carries
     * only a `has_demo` boolean. Handing the raw webinar URL to every page
     * visitor would defeat the expiring per-recipient links it is delivered
     * through — anyone could read it out of the JSON and forward it.
     */
    demo_video_url: { type: String, default: "", trim: true, maxLength: 500 },
    /**
     * 'deleted' is a TOMBSTONE, not a live state.
     *
     * A funnel that was ever published cannot have its row removed outright:
     * freeing the slug would let a later funnel claim the same URL and serve an
     * old ad's traffic a different offer. So a force-delete strips the content
     * and parks the row here — invisible in every admin view, 404 to the
     * public, but still holding its slug against the unique index.
     */
    status: { type: String, required: true, enum: ['draft', 'published', 'archived', 'deleted'], default: 'draft' },
    /** When the row was reduced to a slug-reserving tombstone. */
    purged_at: { type: Date, default: null },
    name: { type: String, required: true, trim: true, maxLength: 200 },
    /**
     * How this funnel is named in the WhatsApp "Which program?" menu, written
     * for the customer ("Pregnancy classes"). Empty = a cleaned-up `name`.
     */
    whatsapp_label: { type: String, default: "", trim: true, maxLength: 80 },
    /**
     * WhatsApp short flow: name, due date, (language), plan with the intro
     * videos, the payment link 5 minutes later, and the batch time only after
     * payment. Off = the full quiz on WhatsApp.
     */
    whatsapp_short_flow: { type: Boolean, default: false },
    /** Intro videos sent with the plan, one per line: "English: https://…". A line with no language is for every language. */
    whatsapp_intro_videos: { type: String, default: "", trim: true, maxLength: 2000 },
    language_options: { type: [LanguageOptionSchema], default: [] },
    created_by: { type: Schema.Types.ObjectId, ref: "Profile" },
    published_at: { type: Date, default: null },
    // Counters are written with atomic $inc from the public tracking endpoint and
    // never read on the public path, so they can't slow the money page down.
    view_count: { type: Number, required: true, default: 0 },
    start_count: { type: Number, required: true, default: 0 },
    checkout_count: { type: Number, required: true, default: 0 },
    last_viewed_at: { type: Date, default: null },
    source_synced_at: { type: Date, default: null },
    source_fingerprint: { type: String, default: "" },
    offer: { type: OfferSchema, required: true },
    theme: { type: ThemeSchema, required: true, default: () => ({ vars: {} }) },
    branding: { type: BrandingSchema, required: true },
    trainer: { type: TrainerSchema, default: null },
    content: { type: ContentSchema, required: true }
}, { timestamps: true });

// NOTE: the indexes for `slug` and `share_token` come from `unique: true` in the
// field definitions above. Re-declaring them here would make Mongoose warn about
// duplicate indexes at boot.

// The admin views: funnels for one course, and the published set by recency.
funnelSchema.index({ course_id: 1, status: 1 });
funnelSchema.index({ status: 1, published_at: -1 });
// Resolving a renamed link. Sparse because most funnels never get renamed.
funnelSchema.index({ previous_slugs: 1 }, { sparse: true });

const Funnel: Model<IFunnel> = model<IFunnel>("Funnel", funnelSchema);

export default Funnel;
