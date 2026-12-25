import {Document, ObjectId, Types} from "mongoose"

// User/Profile interface
export interface IUser extends Document{
    _id:string;
    first_name:string;
    last_name:string;
    email:string;
    phone:string;
    /** A number awaiting OTP proof before it replaces `phone`. */
    pending_phone?:string|null;
    whatsapp_marketing_opt_out_at?:Date|null;
    role:string;
    password?:string; // Made optional since it's conditional
    otp?:string;
    /** Which flow issued the current OTP: login | signup | forgot. */
    otp_purpose?:string;
    otp_attempts?:number;
    otp_locked_until?:Date;
    /** Hashed, single-use proof that a forgot-password OTP was verified. */
    reset_token_hash?:string;
    reset_token_expiry?:Date;
    /** Account provenance: self | admin | google | funnel. */
    signup_source?:string;
    otp_expiry?:Date;
    verified?:boolean;
    googleId?:string; // Added Google ID field
    status?:string;
    pregnancy_stage?:string;
    trimester?:string; // Only required when pregnancy_stage is "Pregnant"
    due_date?:Date; // Expected delivery date; relevant when pregnancy_stage is "Pregnant"
    address?:string;
    pincode?:string;
    medical_conditions?:string;
    work_profession?:string;
    current_pregnancy_week?:number; // Optional; relevant when pregnancy_stage is "Pregnant"
    createdAt?:Date;
    updatedAt?:Date;
    courses?:string[] | ICourse[]; // Array of course ObjectIds or populated course objects
}

// Optional extra profile details collected at signup (separate from the core fields).
export interface IStudentExtraInfo {
    address?: string;
    pincode?: string;
    medical_conditions?: string;
    work_profession?: string;
    current_pregnancy_week?: number;
}

// Categories interface
export interface ICategory extends Document{
    _id:string;
    name:string;
    description?:string;
    courses:string[]; // Array of course ObjectIds
    createdAt?:Date;
    updatedAt?:Date;
}

// Courses interface
export interface ICourse extends Document{
    _id:string;
    title:string;
    description:string;
    image_url?:string;
    duration_hours:number;
    created_by?:string; // references profiles.id
    category?:string; // references categories.id
    is_published:boolean;
    hidden:boolean; // If true, course is hidden from public and can only be accessed by admin-enrolled students
    hidden_from?:'all' | 'students' | 'trainers'; // Who a hidden course is hidden from (default 'all'). Only meaningful when hidden === true.
    free_trial?:boolean; // If true, users can start a one-time 7-day free trial
    partner_yoga_enabled?:boolean; // If true, paid students get the Sunday Partner Yoga bonus
    daily_video_reminder_enabled?:boolean; // If true, students get a WhatsApp reminder on each day a scheduled video appears
    categories?:string[]; // Array of category ObjectIds
    curriculums?:string[]; // Array of curriculum ObjectIds
    types:'live' | 'video' | 'webinar';
    price:IPricing[];
    who_is_suitable_for?:string;
    program_structure?:string;
    intro_video_url?:string; // YouTube link shown on the course purchase page
    createdAt?:Date;
    updatedAt?:Date;
    trainers?:string[]; // Array of trainer ObjectIds
}


// Batch Recording interface
export interface IBatchRecording {
    _id?: string;
    recording_url: string;
    recording_password?: string;
    recorded_at: Date;
    expires_at: Date;
}

// Batches interface
export interface IBatch extends Document{
    _id:string;
    course_id:ObjectId; // references courses.id
    title:string;
    start_date:Date;
    end_date:Date;
    max_students:number;
    students?:ObjectId[]; // references profiles.id
    trainer_id?:ObjectId; // references profiles.id
    schedule?: ObjectId[]; // references batch_schedules.id
    zoom_meeting_id?:string;
    zoom_meeting_password?:string;
    zoom_recurring_meeting_id?:string;
    zoom_recurring_meeting_settings?:any; // jsonb
    zoom_join_url?:string;
    zoom_start_url?:string;
    zoom_meeting_recording_url?:string; // Legacy field
    zoom_meeting_recording_password?:string; // Legacy field
    recordings?: IBatchRecording[]; // New recordings array
    createdAt?:Date;
    updatedAt?:Date;
}

// Batch Schedules interface
export interface IBatchSchedule extends Document{
    _id:string;
    batch_id:ObjectId; // references batches.id
    day_of_week:number; // 0=Sunday, 1=Monday, etc.
    start_time:string; // time format
    end_time:string; // time format
    emailforTheMeeting?:string;
    webinar_link?:string;
    // 'single'   -> webinar_link is the webinar itself (WebinarJam registration URL)
    // 'multiple' -> webinar_link is a page listing several webinars for this slot
    // Decides which MSG91 template / button base the reminder uses.
    webinar_link_mode?:'single'|'multiple';
    /** Optional alternate link for paid ₹99 first-week users. */
    trial_webinar_link?:string;
    /** Template/link mode for trial_webinar_link. */
    trial_webinar_link_mode?:'single'|'multiple';
    createdAt?:Date;
    updatedAt?:Date;
}

// Curriculum interface
export interface ICurriculum extends Document{
    _id:string;
    course_id:Types.ObjectId; // references courses.id
    name:string;
    created_from?:string;
    sections:Types.ObjectId[];
    sections_count:number;
    display:'all' | 'trainer' | 'student' | 'none';
    createdAt?:Date;
    updatedAt?:Date;
}

// Automation type enum
export type AutomationType = 'automatic_suggestions' | 'video_schedules_for_trainers' | 'monthly_schedule' | 'webinar_schedules_for_students';

// Which MSG91 webinar template a link uses. Mirrors IBatchSchedule.webinar_link_mode:
// 'single' -> the webinar itself, 'multiple' -> a page listing several webinars.
export type WebinarLinkModeType = 'single' | 'multiple';

// User display date sub-document interface
export interface IUserDisplayDate {
    user_id: ObjectId; // references profiles.id
    display_date: Date; // Date when material should be displayed for this user
}

// Curriculum Sections interface
export interface ICurriculumSection extends Document{
    _id:string;
    curriculum_id:ObjectId; // references curriculum.id
    name:string;
    description?:string;
    is_prerequisite:boolean;
    section_order:number;
    materials:ObjectId[]; // Array of curriculum material ObjectIds
    display:'all' | 'trainer' | 'student' | 'none';
    automation?:boolean; // Whether automation is enabled for this section
    automation_period?:'days' | 'months'; // Period type for automation
    automation_days?:string[]; // Array of day names (e.g., ['Sunday', 'Monday'])
    automation_months?:Date[]; // Array of dates representing months
    automation_start_day?:string; // Start day name when period is 'days'
    automation_end_day?:string; // End day name when period is 'days'
    automation_start_date?:Date; // Start date when period is 'months'
    automation_end_date?:Date; // End date when period is 'months'
    automation_type?:AutomationType; // Type of automation
    materialSelected?:{userId: ObjectId, materialId: ObjectId, selectedAt: Date}[]; // Array of user-material selections with per-user timestamps
    createdAt?:Date;
    updatedAt?:Date;
}

// Curriculum Materials interface
export interface ICurriculumMaterial extends Document{
    _id:string;
    section_id:ObjectId; // references curriculum_sections.id
    title:string;
    description?:string;
    type:string; // 'video', 'document', 'quiz', etc.
    url?:string;
    content?:string;
    is_required:boolean;
    material_order:number;
    display:'all' | 'trainer' | 'student' | 'none';
    automate:boolean; // Whether automation is enabled for this material
    schedule_type?:'date' | 'day'; // 'date' = fixed date (48h window), 'day' = recurring weekday(s)
    schedule_date?:Date; // Schedule date (required when automate is true and schedule_type is 'date')
    schedule_days?:string[]; // IST weekdays for day-wise automation (e.g. ['monday', 'thursday'])
    schedule_week_interval?:number; // Day-wise only: show every Nth week (1 = every week)
    schedule_anchor_date?:Date; // Day-wise only: a date in a week in which the material shows
    automation_type?:AutomationType; // Type of automation
    user_display_dates?:IUserDisplayDate[]; // Array of user-specific display dates
    // --- webinar_schedules_for_students ---------------------------------------
    // Deliberately separate from the automate/schedule_* fields above, which
    // belong to video_schedules_for_trainers (dashboard visibility). These drive
    // a WhatsApp send instead, and nothing here is read by the display filter.
    webinar_link?:string; // Webinar URL sent to students over WhatsApp
    webinar_link_mode?:WebinarLinkModeType; // Which approved MSG91 template to use
    webinar_schedule_type?:'date' | 'day'; // 'date' = one-off calendar date, 'day' = recurring weekday(s)
    webinar_schedule_date?:Date; // Send date when webinar_schedule_type is 'date'
    webinar_schedule_days?:string[]; // IST weekdays when webinar_schedule_type is 'day'
    webinar_sent_date?:number; // IST YYYYMMDD of the last send — per-day dedup stamp
    webinar_sent_student_ids?:ObjectId[]; // Students already sent to on webinar_sent_date
    createdAt?:Date;
    updatedAt?:Date;
}

// Pricing Plans interface
export interface IPricingPlan extends Document{
    _id:string;
    course_id:ObjectId; // references courses.id
    name:string;
    price:number;
    currency:string;
    is_active:boolean;
    expiry_duration?:string;
    expiry_unit?:string;
    type?:string;
    createdAt?:Date;
    updatedAt?:Date;
}

// Enrollments interface
export interface IEnrollment extends Document{
    _id:string;
    student_id:ObjectId; // references profiles.id
    course_id:ObjectId; // references courses.id
    pricing_plan_id?:ObjectId; // references pricing_plans.id (optional)
    status:string; // 'pending', 'active', 'completed', 'cancelled', 'suspended', 'inactive'
    payment_status:string; // 'pending', 'paid', 'failed', 'refunded', 'unpaid'
    payment_intent_id?:string;
    payment_id?:string;
    expire_date?:Date; // Date when enrollment expires
    razorpay_subscription_id?:string;
    billing_mode?:string;
    is_trial?:boolean; // True for 7-day free-trial enrollments (not yet purchased)
    trial_reminders_sent?:string[]; // Which trial purchase reminders have been sent: 'day4' | 'day6' | '3h'
    renewal_expired_reminders_sent?:string[]; // Which post-expiry renewal reminders have been sent: '1d' | '3d' | '7d'
    createdAt?:Date;
    updatedAt?:Date;
}

// Payments interface
export interface IPayment extends Document{
    _id:string;
    enrollment_id?:ObjectId; // references enrollments.id (optional during payment)
    temporary_enrollment_id?:string; // temporary ID used during checkout
    student_id?:ObjectId; // references profiles.id
    amount:number;
    currency:string;
    payment_method:string;
    status:string; // 'pending', 'completed', 'failed', 'refunded'
    razorpay_payment_id?:string;
    razorpay_order_id?:string;
    razorpay_subscription_id?:string;
    razorpay_invoice_id?:string;
    payment_kind?:string;
    createdAt?:Date;
    updatedAt?:Date;
    
    // Instance methods
    markCompleted(razorpayPaymentId?: string, razorpayOrderId?: string): Promise<IPayment>;
    markFailed(): Promise<IPayment>;
    markRefunded(): Promise<IPayment>;
}

// Payment Transactions interface
export interface IPaymentTransaction extends Document{
    _id:string;
    user_id:string;
    amount:number;
    currency:string;
    status:string;
    payment_method:string;
    transaction_id?:string;
    razorpay_order_id?:string; // links the transaction to its Razorpay order
    razorpay_subscription_id?:string;
    payment_kind?:string;
    payment_date:Date;
    createdAt?:Date;
    updatedAt?:Date;

    // Instance methods
    markCompleted(transactionId?: string): Promise<IPaymentTransaction>;
    markFailed(): Promise<IPaymentTransaction>;
    markRefunded(): Promise<IPaymentTransaction>;
    markCancelled(): Promise<IPaymentTransaction>;
}


export interface IZoomMeeting extends Document{
    _id:string;
    uuid:string;
    batch_id:ObjectId; // references batches.id
    course_id:ObjectId; // references courses.id
    host_id:string;
    host_email:string;
    meeting_id:string;
    meeting_password?:string;
    meeting_url:string;
    meeting_start_url:string;
    createdAt?:Date;
    updatedAt?:Date;
}

/** Zoom type 3 — recurring meeting with no fixed time (persistent room). */
export interface IPermanentZoomMeetingSettings {
    join_before_host: boolean;
    mute_upon_entry: boolean;
    waiting_room: boolean;
    private_meeting: boolean;
    auto_recording: "none" | "local" | "cloud";
}

export interface IPermanentZoomMeeting extends Document {
    _id: string;
    uuid: string;
    meeting_id: string;
    host_id: string;
    host_email: string;
    topic: string;
    type: number;
    status?: string;
    timezone: string;
    agenda?: string;
    join_url: string;
    start_url: string;
    password?: string;
    encrypted_password?: string;
    settings: IPermanentZoomMeetingSettings;
    zoom_created_at: Date;
    is_active: boolean;
    createdAt?: Date;
    updatedAt?: Date;
}

export interface IAttendance extends Document {
    _id:string;
    user_id:string;
    name:string;
    user_email:string;
    join_time:Date;
    leave_time:Date;
    duration:number;
    failover:boolean;
    status:string;
    createdAt?:Date;
    updatedAt?:Date;
}

export interface IAttendanceParent extends Document{
    _id:string;
    batch_id:ObjectId; // references batches.id
    attendance_date:Date;
    attendance:IAttendance[]; // references attendance.id
    createdAt?:Date;
    updatedAt?:Date;
}

export interface IPricing extends Document{
    _id:string;
    duration:number;
    durationType:'daily' | 'weekly' | 'monthly';
    amount:number;
    createdAt?:Date;
    updatedAt?:Date;
}

// SubBatch interface
export interface ISubBatch extends Document{
    _id:string;
    batchId:ObjectId; // references batches.id
    startDate:Date;
    endDate:Date;
    studentId:ObjectId[]; // Array of student ObjectIds, references profiles.id
    schedule?:ObjectId[]; // Array of schedule ObjectIds, references batch_schedules.id (automatically fetched from batch)
    createdAt?:Date;
    updatedAt?:Date;
}

// Material Selection Entry interface (for history tracking)
export interface IMaterialSelectionEntry {
    materialId: ObjectId;
    selectedAt: Date;
}

// User Material Selection History interface
export interface IUserMaterialSelectionHistory extends Document {
    _id: string;
    userId: ObjectId; // references profiles.id
    sectionId: ObjectId; // references curriculum_sections.id
    selections: IMaterialSelectionEntry[]; // Array of material selections with timestamps
    createdAt?: Date;
    updatedAt?: Date;
}

// Extra Class Recording interface
export interface IExtraClassRecording {
    _id?: string;
    recording_url: string;
    recording_password?: string;
    recorded_at: Date;
    expires_at: Date;
}

// Combination rules for permanent (recurring) extra classes.
// Cadence (WEEKLY/MONTHLY) × distribution (ALL/ALTERNATE/PER_DAY).
// "MONTHLY" = the first occurrence of each chosen weekday within each calendar month.
export type ExtraClassRecurrenceRule =
    | 'WEEKLY_ALL' | 'WEEKLY_ALTERNATE' | 'WEEKLY_PER_DAY'
    | 'MONTHLY_ALL' | 'MONTHLY_ALTERNATE' | 'MONTHLY_PER_DAY';

// A single timing (start + end) within a recurrence rule.
export interface IExtraClassTiming {
    start_time: string; // HH:MM (24-hour)
    end_time: string;   // HH:MM (24-hour)
}

// Recurrence rule stored on a permanent-class TEMPLATE (never on temporary docs or occurrences).
export interface IExtraClassRecurrence {
    days: number[];               // weekdays 0-6 (Sun=0), 1-7 entries
    timings: IExtraClassTiming[]; // 1-2 timings
    rule: ExtraClassRecurrenceRule;
    anchor_date: Date;            // defines week/month parity phase (= creation day)
}

// Extra Class interface (for supplementary/one-time classes)
export interface IExtraClass extends Document {
    _id: string;
    // Concrete session date. Present on temporary classes and permanent OCCURRENCES;
    // absent on a permanent TEMPLATE (which is undated and only carries `recurrence`).
    date?: Date;
    start_time?: string; // HH:MM format (24-hour) — absent on templates
    end_time?: string; // HH:MM format (24-hour) — absent on templates
    trainer_id: ObjectId; // references profiles.id
    student_id: ObjectId[]; // Array of student ObjectIds, references profiles.id
    batch_ids?: ObjectId[]; // Optional; batches used to suggest students (multi-batch selection)
    // Temporary vs permanent. Permanent TEMPLATE = class_type 'permanent' + no parent.
    // Permanent OCCURRENCE = class_type 'permanent' + parent_extra_class_id set + has date.
    class_type?: 'temporary' | 'permanent';
    parent_extra_class_id?: ObjectId | null; // set on generated occurrences → their template
    recurrence?: IExtraClassRecurrence; // only on permanent templates
    // Permanent student-list resolution. Dynamic modes re-resolve current members per occurrence.
    student_selection_mode?: 'all' | 'batch' | 'course' | 'manual';
    selection_course_ids?: ObjectId[]; // used when student_selection_mode = 'course'
    qa_form_enabled?: boolean; // permanent: send a Q&A question-form WhatsApp 2 days before
    qa_form_link?: string;     // the Google-Form URL shared in that message
    qa_reminder_sent?: boolean; // occurrence dedupe flag for the Q&A reminder
    zoom_meeting_id?: string;
    zoom_meeting_password?: string;
    zoom_join_url?: string;
    zoom_start_url?: string;
    emailForTheMeeting?: string; // Email used for Zoom meeting — absent on templates
    recordings?: IExtraClassRecording[]; // Recordings array
    createdAt?: Date;
    updatedAt?: Date;
}

// ---------------------------------------------------------------------------
// Marketing funnels
// ---------------------------------------------------------------------------
/**
 * A Funnel is a SNAPSHOT, not a view.
 *
 * Generating one reads Course + Curriculum + Batches + Trainer once and
 * materialises everything the public page needs into this document. The public
 * read is then a single findOne({slug}) with no joins. Three reasons that
 * matters more than the staleness it costs:
 *
 *   1. The public endpoint never touches a Batch, so it CANNOT leak
 *      students[] / zoom_start_url / emailforTheMeeting. Leak-prevention is
 *      structural rather than a projection someone has to keep getting right.
 *   2. A money page must be stable. An admin editing course.price[] must not
 *      silently change the price printed on a live ad's landing page.
 *   3. Admin edits stay plain edits — no "is this field overridden or
 *      inherited?" tri-state, which is where funnel builders go to die.
 *
 * Staleness is paid for explicitly with resync-funnel + source_synced_at.
 */
/** 'deleted' is a slug-reserving tombstone, never a live state. */
export type FunnelStatus = 'draft' | 'published' | 'archived' | 'deleted';
export type FunnelTemplate = 'p101_week1_v1';

/** One quiz option. `id` is the stable key everything else references. */
export interface IFunnelQuizOption {
    /** Stable slug, e.g. 'back_hip_pain'. NEVER the label — see IFunnel docs. */
    id: string;
    label: string;
    /**
     * Side effects a pick has on the rest of the funnel. These replace the
     * literal string comparisons (`=== 'Yes, some restrictions'`) that the
     * original hardcoded component did in three separate places, so adding an
     * option becomes a data edit instead of a code edit.
     */
    restricts_exercise?: boolean;
    includes_partner_seat?: boolean;
}

export interface IFunnelQuizSlider {
    min: number;
    max: number;
    step: number;
    default: number;
    unit_label: string;
    min_label?: string;
    max_label?: string;
}

export interface IFunnelQuizQuestion {
    id: string;
    kind: 'slider' | 'choice' | 'contact' | 'name_date';
    title: string;
    subtitle?: string;
    /** Large lead-in paragraph shown above the title. Only 'name_date' uses it. */
    intro?: string;
    options?: IFunnelQuizOption[];
    slider?: IFunnelQuizSlider;
    /**
     * Which Profile field this answer is written through to at registration.
     * Read by the passwordless-registration flow; the renderer ignores it.
     */
    profile_field?: string | null;
    required: boolean;
}

/** Plan-page headline, keyed by the option id the visitor picked. */
export interface IFunnelConcernCopy {
    option_id: string;
    headline: string;
    paragraph: string;
}

export interface IFunnelModule {
    id: string;
    title: string;
    /**
     * Shown instead of `title` when a picked option sets restricts_exercise.
     * Replaces the old RESTRICT_SWAP map, which was keyed on exact module
     * strings and silently stopped substituting whenever a title was reworded.
     */
    restricted_title?: string;
    /** Provenance, so resync can tell derived modules from authored ones. */
    source_material_id?: ObjectId | null;
}

/** One row of the "what happens in your first week" list. */
export interface IFunnelWeekOneRow {
    /** 0 = Sunday, matching BatchSchedule.day_of_week. */
    day_of_week: number;
    session_title: string;
    restricted_title?: string;
    /**
     * "HH:MM" 24h. null means "follows the batch time the visitor selected" —
     * a literal value is how a fixed slot (the Saturday Q&A) is expressed.
     */
    fixed_start_time?: string | null;
    duration_minutes?: number | null;
    mode: 'live' | 'recorded' | 'none';
    note?: string;
}

/**
 * A PHASE of the programme, not a calendar month. The renderer walks 4-week
 * windows forward from the visitor's current week and looks up which phase each
 * window's END falls into — which is exactly what the original hardcoded
 * `if (end <= 28 / 32 / 36 / else)` ladder did, just stored honestly.
 */
export interface IFunnelBand {
    id: string;
    from_week: number;
    to_week: number;
    focus: string;
    module_ids: string[];
}

export interface IFunnelBatchOption {
    id: string;
    /** Display form, e.g. '6:30 AM'. */
    label: string;
    /** Canonical "HH:MM" 24h. */
    start_time: string;
    /** The real Batch this maps to. null when the option is a placeholder. */
    batch_id?: ObjectId | null;
}

/**
 * ALL AMOUNTS ARE INTEGER PAISE. Never store a formatted "₹99" — the renderer
 * formats, and every copy field that mentions money is a {{template}} over
 * these numbers so the FAQ can't drift out of sync with the actual charge.
 */
export interface IFunnelOffer {
    currency: 'INR';
    first_period_amount: number;
    first_period_days: number;
    first_period_label: string;
    first_period_refundable: boolean;
    recurring_amount: number;
    recurring_interval: 'daily' | 'weekly' | 'monthly';
    /**
     * What the consent copy tells the customer. Under the Subscriptions API the
     * real ceiling is an account-level Razorpay setting, so this is a display +
     * audit value: it records the exact number shown on the exact date.
     */
    mandate_max_amount: number;
    total_count: number;
    /** Minutes the mandate-authorisation window stays open (Razorpay expire_by). */
    auth_window_minutes: number;
    /** Days of slack added to enrollment.expire_date to cover the retry ladder. */
    grace_days: number;
    /** Which course.price[] tier the recurring amount came from, for resync. */
    source_price_id?: ObjectId | null;
    plan_code: string;
    /** Written back by the billing flow once a Razorpay Plan is created/cached. */
    razorpay_plan_id?: string | null;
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
    /** Shown under the pay button, about the Razorpay hand-off. */
    pay_footnote: string;
    consent_text: string;
    partner_bonus_text?: string;
}

export interface IFunnelBranding {
    org_name: string;
    /** Empty means the client falls back to the bundled logo asset. */
    logo_url?: string;
    logo_alt: string;
    rating_line?: string;
    city?: string;
    support_phone?: string;
    /** Digits only, e.g. '919088101101'. */
    whatsapp_number?: string;
    whatsapp_join_text?: string;
    whatsapp_demo_text?: string;
    footer_line?: string;
    app_url?: string;
    font_family?: string;
    page_title?: string;
}

/**
 * Trainer block. `bio`/`photo_url` are authored here rather than derived
 * because Profile carries neither, and course population only ever selects
 * first_name/last_name.
 */
export interface IFunnelTrainer {
    profile_id?: ObjectId | null;
    name: string;
    bio?: string;
    photo_url?: string;
    video_url?: string;
    /** Extracted at write time so the renderer never parses a URL. */
    video_embed_id?: string;
    video_caption?: string;
}

export interface IFunnelTestimonial {
    id: string;
    quote: string;
    name: string;
    meta?: string;
    /** Seed/example content. Publishing with these still set raises a warning. */
    is_seed?: boolean;
}

export interface IFunnelFaq {
    id: string;
    question: string;
    answer: string;
}

export interface IFunnelAsset {
    id: string;
    slot: 'book_photo' | 'hero' | 'og';
    url: string;
    alt?: string;
    caption?: string;
}

export interface IFunnelContent {
    hero: {
        greeting_template: string;
        greeting_anonymous: string;
        week_heading_template: string;
        due_line_template: string;
        due_line_done: string;
        total_weeks: number;
    };
    quiz: {
        questions: IFunnelQuizQuestion[];
        step_label_template: string;
        build_lines: string[];
        submit_cta: string;
        continue_cta: string;
        form_note: string;
        /** Greeting above the first question's heading. Supports {{org_name}}. */
        welcome_text: string;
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
    concerns: IFunnelConcernCopy[];
    concern_fallback_option_id: string;
    restriction_note: string;
    batch_options: IFunnelBatchOption[];
    /** True when no real Batch existed and config placeholders were used. */
    batch_options_are_placeholder: boolean;
    week_one: {
        heading: string;
        note: string;
        note_restricted: string;
        rows: IFunnelWeekOneRow[];
        /**
         * Where `rows` came from.
         *
         * 'derived'  - read off the course's batch schedule, and refreshed on
         *              every resync like any other derived content.
         * 'manual'   - an admin wrote this routine by hand. Resync must then
         *              leave it alone, or the next refresh would silently
         *              replace a curated first week with raw class titles.
         */
        rows_source: 'derived' | 'manual';
    };
    modules: IFunnelModule[];
    /** True when the curriculum yielded fewer modules than the bands need. */
    modules_incomplete: boolean;
    bands: IFunnelBand[];
    band_labels: {
        section_heading: string;
        swipe_hint: string;
        first_tag: string;
        nth_tag_template: string;
        count_template: string;
        first_tone_var: string;
        nth_tone_var: string;
    };
    testimonials: IFunnelTestimonial[];
    testimonials_heading: string;
    faq: IFunnelFaq[];
    faq_heading: string;
    assets: IFunnelAsset[];
    /** Shown under the printed-guide photo, and under its empty state too. */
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

export interface IFunnel extends Document {
    _id: string;
    course_id: ObjectId;
    /** Human-readable public key. Unique. */
    slug: string;
    /**
     * Every slug this funnel has ever had. Renaming a live link would otherwise
     * kill every existing share and every running ad; the resolver falls back
     * through here so an old URL keeps working.
     */
    previous_slugs: string[];
    /**
     * Immutable opaque alias, minted once. Survives slug renames, which some ad
     * platforms prefer over redirect churn.
     */
    share_token: string;
    template: FunnelTemplate;
    status: FunnelStatus;
    /** Admin-facing label; defaults to the course title. */
    name: string;
    /** Customer-facing name in the WhatsApp program menu; empty = cleaned-up name. */
    whatsapp_label?: string;
    /** WhatsApp short flow: plan and payment link first, batch time after payment. */
    whatsapp_short_flow?: boolean;
    /** Intro videos for the WhatsApp plan, one per line: "English: https://…". */
    whatsapp_intro_videos?: string;
    language_options?: {
        id: string;
        label: string;
        course_id: ObjectId;
        batch_options: IFunnelBatchOption[];
    }[];
    created_by?: ObjectId;
    published_at?: Date | null;
    /** Webinar link for the exit-intent free demo. Never sent to the client. */
    demo_video_url?: string;
    /** Set when the row was reduced to a slug-reserving tombstone. */
    purged_at?: Date | null;
    view_count: number;
    start_count: number;
    checkout_count: number;
    last_viewed_at?: Date | null;
    /** When the snapshot was last taken from the Course, and of what. */
    source_synced_at?: Date | null;
    source_fingerprint?: string;
    offer: IFunnelOffer;
    /** Overrides only, e.g. '--p101-primary' -> '#C21B14'. Starts empty. */
    theme: { vars: Record<string, string> };
    branding: IFunnelBranding;
    trainer?: IFunnelTrainer | null;
    content: IFunnelContent;
    createdAt?: Date;
    updatedAt?: Date;
}

/**
 * One quiz submission from a marketing funnel.
 *
 * Append-only: retaking the quiz writes a new document rather than overwriting.
 * `Profile` is the app's mutable current state (the student can correct their
 * week from their profile page); `FunnelLead` is the immutable submission log,
 * which is what makes "what did she actually answer, and when?" answerable.
 *
 * Marketing-only answers live here and nowhere else. Answers that have a real
 * profile home are ALSO written through to `Profile`, so existing features
 * (mandatory-info completeness, the admin learner view) work unchanged.
 */
export interface IFunnelLeadAnswer {
    question_key: string;
    /** The question text as displayed at submission time. */
    question_text?: string;
    /** Always stringified, so a mixed-type answer set stays queryable. */
    answer: string;
}

export interface IFunnelLead extends Document {
    _id: string;
    profile_id: ObjectId;
    funnel_slug: string;
    funnel_id?: ObjectId | null;
    answers: IFunnelLeadAnswer[];
    // Normalised projections of the answers above, for reporting.
    week?: number;
    first_baby?: boolean;
    main_concern?: string;
    exercise_restricted?: string;
    partner_joining?: string;
    batch_preference?: string;
    // Attribution. Cheap to capture now, impossible to backfill later.
    utm?: {
        source?: string;
        medium?: string;
        campaign?: string;
        content?: string;
        term?: string;
    };
    referrer?: string;
    /** sha256(ip + pepper) — abuse forensics without storing an address. */
    ip_hash?: string;
    user_agent?: string;
    /** Ad-click ids and Meta cookies, for matching the server-side conversions. */
    gclid?: string;
    fbclid?: string;
    fbp?: string;
    fbc?: string;
    /** The sign-up conversion has reached Meta. */
    capi_signup_sent_at?: Date | null;
    is_new_account: boolean;
    /** Stamped when the first payment clears. */
    converted_at?: Date | null;

    /**
     * Nurture stages already delivered ('stage1' | 'stage2' | 'stage3').
     * Persisted rather than held in memory so a worker restart cannot re-send a
     * message this person has already had.
     */
    nurture_sent?: string[];
    /** When the most recent nurture stage was actually delivered. */
    nurture_last_sent_at?: Date | null;

    /**
     * Win-back stages already delivered ('cancel_stage2' | 'cancel_stage3') to
     * someone who authorised the mandate and then cancelled before the first
     * recurring debit.
     *
     * Deliberately a SEPARATE list from `nurture_sent`. The two sequences run on
     * different clocks — the one above from registration, this one from the
     * cancellation — and the same person can legitimately be in both over her
     * lifetime. Sharing one array would make "already sent" ambiguous and let a
     * pre-purchase stage suppress a post-cancellation one.
     */
    cancel_nurture_sent?: string[];
    /** When the most recent win-back stage was actually delivered. */
    cancel_nurture_last_sent_at?: Date | null;

    /** Unguessable id in the offer link, resolved server-side at checkout. */
    discount_token?: string | null;
    /** Percent off the first-period amount. Never read from the client. */
    discount_percent?: number | null;
    /** After this the token stops discounting, which is what makes the copy true. */
    discount_expires_at?: Date | null;

    createdAt?: Date;
    updatedAt?: Date;
}

// ---------------------------------------------------------------------------
// Recurring billing (Razorpay UPI Autopay)
// ---------------------------------------------------------------------------
/**
 * Our own lifecycle enum, deliberately not Razorpay's raw string.
 *
 * Razorpay's value is mirrored separately in `razorpay_status`, which lets the
 * reconciliation job DETECT drift by comparing the two, gives us `paused` (real
 * via the pause API but absent from the create-API status list), and means a
 * future status added upstream cannot throw a Mongoose validation error from
 * inside a webhook handler.
 */
export type SubscriptionState =
    | 'created'        // local row + Razorpay subscription exist, mandate not yet approved
    | 'authenticated'  // mandate approved and the first-period amount captured
    | 'active'         // recurring cycle running
    | 'pending'        // a debit failed; Razorpay is retrying (T+1..T+3)
    | 'halted'         // retries exhausted — usually means revoked in the UPI app
    | 'paused'
    | 'cancelled'
    | 'completed'      // total_count exhausted
    | 'expired';       // never authorised before expire_by / start_at

export interface IRazorpaySubscription extends Document {
    _id: string;
    student_id: ObjectId;
    /** String to mirror PaymentTransaction.user_id, which is also a string. */
    user_id: string;
    course_id: ObjectId;
    /** Where she bought: the website funnel or the WhatsApp funnel. */
    channel?: 'website' | 'whatsapp';
    enrollment_id?: ObjectId | null;
    funnel_id?: ObjectId | null;
    offer_key?: string | null;

    razorpay_subscription_id: string;
    razorpay_plan_id: string;
    razorpay_customer_id?: string | null;
    razorpay_token_id?: string | null;
    short_url?: string | null;

    // PAISE. This model talks to Razorpay, so it uses Razorpay's unit; Payment
    // stays in rupees because it talks to the admin UI. Converted at exactly one
    // place, in the repository.
    upfront_amount_paise: number;
    /** Snapshot: a later course price edit must not change an existing mandate. */
    recurring_amount_paise: number;
    /** How often recurring_amount_paise is debited. Missing on older rows = monthly. */
    billing_interval?: 'weekly' | 'monthly';
    /** What the consent copy told the customer, kept for audit. */
    mandate_max_paise?: number | null;
    currency: string;
    payment_method?: string | null;
    upi_vpa_masked?: string | null;

    state: SubscriptionState;
    /** Razorpay's raw status, for drift detection. */
    razorpay_status?: string | null;
    total_count: number;
    paid_count: number;
    remaining_count: number;
    auth_attempts: number;
    start_at?: Date | null;
    expire_by?: Date | null;
    /** Next scheduled debit; drives the courtesy reminder. */
    charge_at?: Date | null;
    current_start?: Date | null;
    /** Drives enrollment.expire_date. */
    current_end?: Date | null;
    ended_at?: Date | null;
    authenticated_at?: Date | null;
    cancelled_at?: Date | null;
    cancel_reason?: string | null;
    cancel_at_cycle_end?: boolean;
    /**
     * When she DECIDED to leave, as distinct from when the mandate finally died.
     *
     * `cancelled_at` is not a substitute. An end-of-cycle cancellation leaves
     * the row `active` with no timestamp at all until Razorpay flips it days
     * later, and a halted mandate never sets `cancelled_at` — so anything timed
     * off the decision (the win-back sequence) would fire days late or never.
     * Stamped by every cancellation path and never overwritten, so it survives
     * the later state change.
     */
    cancel_requested_at?: Date | null;

    /** When the day-2 post-purchase "free bonus" WhatsApp went out, if ever. */
    free_bonus_sent_at?: Date | null;

    last_charge_at?: Date | null;
    last_failure_at?: Date | null;
    last_failure_code?: string | null;
    last_failure_description?: string | null;
    consecutive_failures: number;

    /** ISO dates already reminded about, so a reminder cannot fire twice. */
    predebit_reminders_sent: string[];

    last_synced_at?: Date | null;
    drift_detected_at?: Date | null;

    /** Exactly what we put in Razorpay's notes, for disaster recovery. */
    notes_snapshot?: Record<string, string>;
    batch_id?: ObjectId | null;
    batch_joined?: boolean;
    /** When today's class link was sent right after the funnel welcome. Set once. */
    today_class_link_sent_at?: Date | null;
    /** The ₹99 / first-month conversions have reached Meta (see funnelConversions). */
    conversion_demo_sent_at?: Date | null;
    conversion_first_month_sent_at?: Date | null;
    /** The browser reported firing the ₹99 ad-platform tags (see markBrowserTracked). Set once. */
    browser_conversion_at?: Date | null;
    browser_conversion_source?: 'handler' | 'poll' | null;
    browser_conversion_tags?: { gtag: boolean; fbq: boolean } | null;
    /** Demo-week WhatsApps already sent for this mandate (see funnelDemoWeek). */
    demo_week_sent?: string[];
    createdAt?: Date;
    updatedAt?: Date;
}

/**
 * Persisted webhook envelope, so a delivery is never lost.
 *
 * Razorpay disables a webhook endpoint after 24h of continuous non-2xx, so
 * "process before ACK" would let one poison event silence every future event for
 * the whole account. Instead we persist, ACK, and process from here — with a
 * retry cron draining failures.
 */
export interface IRazorpayWebhookEvent extends Document {
    _id: string;
    /** x-razorpay-event-id, or a hash of the body. UNIQUE — the idempotency key. */
    event_id: string;
    event: string;
    account_id?: string;
    /** Verbatim, for replay and forensics. */
    raw_body: string;
    signature: string;
    razorpay_subscription_id?: string | null;
    razorpay_payment_id?: string | null;
    razorpay_order_id?: string | null;
    status: 'received' | 'processing' | 'processed' | 'failed' | 'ignored' | 'dead';
    attempts: number;
    next_attempt_at?: Date | null;
    last_error?: string | null;
    processed_at?: Date | null;
    event_created_at?: Date | null;
    createdAt?: Date;
    updatedAt?: Date;
}

/** One row per debit attempt, so the arithmetic is always reconstructable. */
export interface IMandateDebitAudit extends Document {
    _id: string;
    subscription_id?: ObjectId | null;
    razorpay_subscription_id?: string;
    enrollment_id?: ObjectId | null;
    student_id?: ObjectId | null;
    course_id?: ObjectId | null;
    razorpay_payment_id?: string | null;
    razorpay_invoice_id?: string | null;
    cycle_number?: number;
    amount_paise?: number;
    kind: 'upfront' | 'recurring' | 'retry';
    old_expire_date?: Date | null;
    new_expire_date?: Date | null;
    computed_from?: string;
    outcome: string;
    webhook_event_id?: string;
    notes?: string | null;
    createdAt?: Date;
}

/** Cache of Razorpay Plans, which are immutable and one per price point. */
export interface IRazorpayPlan extends Document {
    _id: string;
    amount_paise: number;
    currency: string;
    period: string;
    interval: number;
    razorpay_plan_id: string;
    item_name?: string;
    course_id?: ObjectId | null;
    createdAt?: Date;
}
