import 'dotenv/config'
export const env = {
    port: process.env.PORT,
    openaiApiKey: process.env.OPENAI_API_KEY,
    jwtSecret: process.env.JSON_WEB_TOKEN_SECRET,
    jwtNextTokenSecret: process.env.JSON_WEB_NEXTTOKEN_SECRET,
    mongoUri: process.env.MONGODB_URI,
    mongoDbName: process.env.DB_NAME,
    zoomAccountId: process.env.ZOOM_ACCOUNT_ID,
    zoomClientId: process.env.ZOOM_CLIENT_ID,
    zoomClientSecret: process.env.ZOOM_CLIENT_SECRET,
    zoomAuthUri: process.env.ZOOM_AUTH_URI,
    cloud_name: process.env.CLOUDINARY_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.API_SECRET,
    zoomBaseUri: process.env.ZOOM_BASE_URI,
    // Live-class meeting provider: "zoom" (default, current behaviour) or "meet".
    // Flip to "meet" only once the Google Meet env vars below are set; flip back
    // to "zoom" to roll back. Already-created links keep working either way.
    meetingProvider: (process.env.MEETING_PROVIDER || "zoom").toLowerCase(),
    // Google Meet. Two auth modes; the OAuth one wins when its refresh token is set.
    //
    // (a) OAuth refresh token (recommended when only ONE Workspace account hosts):
    //     the host account (googleMeetHostEmail) approves access once via
    //     scripts/get-meet-refresh-token.ts. Every space is owned by that account and
    //     every recording lands in its Drive. Use an "Internal" consent screen so the
    //     refresh token does not expire after 7 days (see the Gmail note below).
    googleMeetOauthClientId: process.env.GOOGLE_MEET_OAUTH_CLIENT_ID,
    googleMeetOauthClientSecret: process.env.GOOGLE_MEET_OAUTH_CLIENT_SECRET,
    googleMeetOauthRefreshToken: process.env.GOOGLE_MEET_OAUTH_REFRESH_TOKEN,
    // The Workspace account that owns every Meet space. In OAuth mode it is the
    // account that gave consent. Overrides the per-class host emails (the
    // pregnancy101.in addresses are not Workspace users, so they cannot own spaces).
    googleMeetHostEmail: process.env.GOOGLE_MEET_HOST_EMAIL,
    // (b) Service account with domain-wide delegation, impersonating Workspace users.
    //     Needs a super-admin on the Workspace domain.
    googleMeetServiceAccountEmail: process.env.GOOGLE_MEET_SERVICE_ACCOUNT_EMAIL,
    // PEM private key; literal "\n" sequences in the env value are expanded.
    googleMeetServiceAccountKey: process.env.GOOGLE_MEET_SERVICE_ACCOUNT_KEY,
    // OPEN = anyone with the link joins (matches Zoom's no-login join);
    // TRUSTED = Workspace members + invited; RESTRICTED = invited only.
    googleMeetAccessType: (process.env.GOOGLE_MEET_ACCESS_TYPE || "OPEN").toUpperCase(),
    googleClientID: process.env.GOOGLE_CLIENT_ID,
    googleClientSecret: process.env.GOOGLE_CLIENT_SECRET,
    razorpayKeyId: process.env.RAZORPAY_KEY_ID,
    razorpayKeySecret: process.env.RAZORPAY_KEY_SECRET,
    // Signing secret for the Razorpay webhook, set per-endpoint in the Razorpay
    // dashboard. Distinct from the API key secret above. Without it every webhook
    // is rejected, so recurring UPI Autopay debits are never recorded.
    razorpayWebhookSecret: process.env.RAZORPAY_WEBHOOK_SECRET,
    whatsappApiMessageBaseUri: process.env.WHATSAPP_MESSAGE_BASE_URI,
    whatsappApiMessageToken: process.env.WHATSAPP_MESSAGE_TOKEN,
    whatsappApiMessagePhoneNumberId: process.env.WHATSAPP_MESSAGE_PHONE_NUMBER_ID,
    whatsappApiMessageOtpTemplateId: process.env.WHATSAPP_MESSAGE_OTP_TEMPLATE_ID,
    whatsappApiMessageRemainderTemplateId: process.env.WHATSAPP_MESSAGE_REMAINDER_TEMPLATE_ID,
    whatsappApiMessageCourseExpireRemainderTemplateId: process.env.WHATSAPP_MESSAGE_COURSE_EXPIRE_REMAINDER_TEMPLATE_ID,
    whatsappApiMessageForgotPasswordTemplateId: process.env.FORGOT_PASSWORD_TEMPLATE_ID,
    // MSG91 WhatsApp Business API — primary channel for delivering OTPs.
    // OTP is still generated and verified against our own DB; MSG91 only delivers it.
    msg91AuthKey: process.env.MSG91_AUTH_KEY,
    msg91WaBaseUri: process.env.MSG91_WA_BASE_URI || "https://control.msg91.com/api/v5/whatsapp/whatsapp-outbound-message/bulk/",
    // WhatsApp number registered/integrated inside the MSG91 dashboard (digits only, with country code).
    msg91WaIntegratedNumber: process.env.MSG91_WA_INTEGRATED_NUMBER,
    // Approved WhatsApp Authentication template names in MSG91.
    msg91WaOtpTemplate: process.env.MSG91_WA_OTP_TEMPLATE,
    msg91WaForgotTemplate: process.env.MSG91_WA_FORGOT_TEMPLATE,
    // Live-class / meeting reminder template (body variable = Zoom join link).
    msg91WaReminderTemplate: process.env.MSG91_WA_REMINDER_TEMPLATE,
    // Webinar reminder template. Unlike the live-class one above it has NO body
    // variables — the link is a "Join Now" URL button.
    msg91WaWebinarTemplate: process.env.MSG91_WA_WEBINAR_TEMPLATE,
    // Base URL a stored `webinar_link` is expected to sit under. A WhatsApp URL
    // button is <base>/{{1}}, so only the trailing segment of webinar_link is sent
    // as the button value. Trailing slashes are ignored.
    //
    // NOTE: when expiring links are on (linkDelivery === 'button') the value
    // actually sent is our own token and the template's button base is
    // <LINK_BASE_URL>/r, not this. This var then serves only to validate STORED
    // links — warnIfWebinarLinkOffBase() at save time and `pnpm diag:webinar-links`
    // — so it must keep pointing at the real webinar host.
    msg91WaWebinarButtonBaseUrl:
        process.env.MSG91_WA_WEBINAR_BUTTON_BASE_URL || "https://event.webinarjam.com/k50r1k/register",
    // Multi-webinar reminder template, used when a schedule's webinar_link points at a
    // page listing several webinars instead of one webinar. Same shape as the template
    // above (no body variables, one "Join Now" URL button) — it exists only because that
    // page sits under a DIFFERENT base URL, and a template's button base is fixed at
    // approval time.
    msg91WaWebinarMultiTemplate: process.env.MSG91_WA_WEBINAR_MULTI_TEMPLATE,
    // Base URL a 'multiple' mode webinar_link is expected to sit under. Same
    // validation-only caveat as msg91WaWebinarButtonBaseUrl above once expiring
    // links are on — keep it pointing at the listing page.
    msg91WaWebinarMultiButtonBaseUrl:
        process.env.MSG91_WA_WEBINAR_MULTI_BUTTON_BASE_URL || "https://pregnancy-101.netlify.app",
    // Course expiry / renewal reminder template (body variable = payment link).
    msg91WaExpiryTemplate: process.env.MSG91_WA_EXPIRY_TEMPLATE,
    // Pregnancy squats routine template ({{1}} = name, {{2}} = routine line).
    msg91WaRoutineTemplate: process.env.MSG91_WA_ROUTINE_TEMPLATE,
    // Free-trial purchase reminder template ({{1}} = name, {{2}} = urgency line, button URL var = course id).
    msg91WaTrialTemplate: process.env.MSG91_WA_TRIAL_TEMPLATE,
    // Post-due-date "Enroll Now" template ({{1}} = name body var, button URL var = course id).
    msg91WaPostDueTemplate: process.env.MSG91_WA_POSTDUE_TEMPLATE,
    // Course id injected into the Enroll Now button URL variable.
    msg91WaPostDueCourseId: process.env.MSG91_WA_POSTDUE_COURSE_ID || "6912f3b37cb6ad8062fbb686",
    // Post-expiry renewal reminder template ({{1}} = name, {{2}} = urgency line, button URL var = course id).
    // Sent 1 / 3 / 7 days after a paid enrollment's expire_date has passed.
    msg91WaRenewalExpiredTemplate: process.env.MSG91_WA_RENEWAL_EXPIRED_TEMPLATE,
    // Automatic-suggestions "select your video" reminder ({{1}} = name, button URL var = course id).
    // Sent at 7 PM IST the evening before a section's automation_start_day.
    msg91WaVideoSelectionTemplate: process.env.MSG91_WA_VIDEO_SELECTION_TEMPLATE,
    // "Today's video is live" reminder (no link). 3 body vars:
    // {{1}} first name, {{2}} course title, {{3}} today's session title(s).
    // Unset = the daily video reminder sends nothing.
    msg91WaDailyVideoTemplate: process.env.MSG91_WA_DAILY_VIDEO_TEMPLATE,
    // Permanent extra-class Q&A question-form reminder. 7 body vars:
    // {{1}} day, {{2}} day, {{3}} start, {{4}} end, {{5}} day, {{6}} cutoff, {{7}} form link.
    // Sent 9 AM IST, 2 days before each session, to the class's selected students.
    msg91WaQaFormTemplate: process.env.MSG91_WA_QA_FORM_TEMPLATE,
    // ---- UPI Autopay mandate messages ---------------------------------
    // All three are courtesy messages, never the regulatory pre-debit
    // notification (the payer's bank/PSP owns that). Unset simply disables the
    // corresponding message; mandates keep working either way.
    // T-1 reminder: {{1}} name, {{2}} amount, {{3}} debit date.
    msg91WaMandateDebitTemplate: process.env.MSG91_WA_MANDATE_DEBIT_TEMPLATE,
    // Pre-debit reminder for WEEKLY mandates (sent before every weekly debit).
    // Same body values: {{1}} name, {{2}} amount, {{3}} debit date.
    msg91WaMandateDebitWeeklyTemplate: process.env.MSG91_WA_MANDATE_DEBIT_WEEKLY_TEMPLATE,
    // Sent when a debit fails and Razorpay is retrying — the highest-value
    // message in the set, since it is the one that saves the revenue.
    msg91WaMandateFailedTemplate: process.env.MSG91_WA_MANDATE_FAILED_TEMPLATE,
    // Win-back once the retry ladder is exhausted.
    msg91WaMandateHaltedTemplate: process.env.MSG91_WA_MANDATE_HALTED_TEMPLATE,
    // Free demo class, sent from the funnel's exit-intent popup. Three body
    // variables (first name, demo length, first-period price) and TWO url
    // buttons: <LINK_BASE_URL>/r/{{1}} for the expiring demo link, and
    // <LINK_BASE_URL>/f/{{1}} for "<slug>/plan", which is permanent.
    msg91WaDemoTemplate: process.env.MSG91_WA_DEMO_TEMPLATE,
    // Sent once the customer's WhatsApp number is verified, at the end of the
    // funnel. Two body variables: first name and org name. No buttons.
    msg91WaFunnelWelcomeTemplate: process.env.MSG91_WA_FUNNEL_WELCOME_TEMPLATE,
    // Shown in the message body as the demo's length, e.g. "40 minutes".
    funnelDemoLengthLabel: process.env.FUNNEL_DEMO_LENGTH_LABEL || "40 minutes",
    // Template language code as configured in MSG91 (e.g. en, en_US).
    msg91WaLang: process.env.MSG91_WA_LANG || "en_US",

    // ---- expiring webinar links (self-hosted) -------------------------------
    // Each recipient gets their OWN link, served by GET /r/:token on this app,
    // that stops working linkTtlHours hours after it is minted. No third party is
    // involved — see webinarLink.service.ts and linkRedirect.controller.ts.
    //
    // Entirely optional and fails open: with LINK_EXPIRY_ENABLED unset/false, or
    // linkBaseUrl missing, webinar sends behave exactly as they did before.
    linkExpiryEnabled: process.env.LINK_EXPIRY_ENABLED === "true",
    // Public origin this app is reachable at, WITHOUT a trailing slash. Tokens are
    // handed out as `${linkBaseUrl}/r/${token}`, so in 'button' delivery this must
    // match the MSG91 templates' approved button URL minus the "/{{1}}":
    //   template button = https://app.pregnancy101.in/r/{{1}}
    //   LINK_BASE_URL   = https://app.pregnancy101.in
    linkBaseUrl: (process.env.LINK_BASE_URL || "").replace(/\/+$/, ""),
    // How the link reaches the student:
    //   'button' -> the existing webinar templates, token as the URL button value.
    //               Requires their button URL to have been edited to
    //               <LINK_BASE_URL>/r/{{1}} and re-approved by Meta.
    //   'inline' -> the existing live-class template, full link in the message
    //               body. Needs NO template edit, because a body variable accepts
    //               any URL. Use this while the webinar templates are In Review.
    linkDelivery: process.env.LINK_DELIVERY === "button" ? "button" : "inline",
    // How long a minted link keeps working, in hours. This is the ONLY expiry
    // rule — there is no click limit.
    linkTtlHours: Number(process.env.LINK_TTL_HOURS || 72),
    // How long a token is REUSED for, in hours, so the 30- and 15-minute
    // reminders for one class carry the same link. Keep it shorter than the gap
    // between consecutive sessions (currently >= 2h) so each session gets a
    // fresh link with its own full linkTtlHours lifetime.
    linkReuseHours: Number(process.env.LINK_REUSE_HOURS || 1),
    // Where a dead link redirects. Blank = a built-in minimal "link expired" page,
    // so this works with no frontend route needing to exist.
    linkExpiredUrl: process.env.LINK_EXPIRED_URL,

    // ---------------------------------------------------------------------
    // Marketing funnels
    // ---------------------------------------------------------------------
    // Branding stamped onto a funnel when it is generated. Before this block the
    // org name, city, support number and WhatsApp number were hardcoded in five
    // separate files; centralising them here gives per-install branding without
    // building a tenant model. Defaults reproduce today's values exactly, so an
    // install that sets none of these behaves as before.
    //
    // Snapshotted onto each funnel at generate time rather than read at render
    // time, so changing one of these does not silently rewrite a live ad's page.
    funnelOrgName: process.env.FUNNEL_ORG_NAME || "Rita's Pregnancy 101",
    funnelLogoAlt: process.env.FUNNEL_LOGO_ALT || "Rita's Pregnancy 101",
    // Absolute URL. Blank = the client falls back to its bundled logo asset.
    funnelLogoUrl: process.env.FUNNEL_LOGO_URL || "",
    funnelCity: process.env.FUNNEL_CITY || "Ahmedabad",
    funnelSupportPhone: process.env.FUNNEL_SUPPORT_PHONE || "+91 84606 03870",
    // Digits only, country code included, no '+' — dropped straight into a
    // wa.me/api.whatsapp.com URL.
    funnelWhatsappNumber: (process.env.FUNNEL_WHATSAPP_NUMBER || "919088101101").replace(/\D/g, ""),
    funnelRatingLine: process.env.FUNNEL_RATING_LINE || "4.8 · 5,000+ mothers",
    // Where "Start your first session now" sends a paid customer.
    funnelAppUrl: (process.env.FUNNEL_APP_URL || "https://app.pregnancy101.in/courses").replace(/\/+$/, ""),
    funnelFontFamily: process.env.FUNNEL_FONT_FAMILY || "Figtree",
    // Default offer, overridable per funnel at generate time.
    funnelFirstPeriodAmountPaise: Number(process.env.FUNNEL_FIRST_PERIOD_AMOUNT_PAISE || 9900),
    funnelFirstPeriodDays: Number(process.env.FUNNEL_FIRST_PERIOD_DAYS || 7),
    // What the consent copy promises. Under the Razorpay Subscriptions API the
    // real ceiling is an account-level dashboard setting, so this is the number
    // we DISPLAY and store for audit — keep the two in agreement deliberately.
    funnelMandateMaxPaise: Number(process.env.FUNNEL_MANDATE_MAX_PAISE || 150000),
    funnelGraceDays: Number(process.env.FUNNEL_GRACE_DAYS || 3),

    // Funnel accounts are created from a name and a WhatsApp number, but Profile
    // requires a unique email. A synthetic address is minted on the RFC 2606
    // reserved .invalid TLD so no mail can ever reach a real mailbox by mistake.
    // The phone prefix makes support lookups possible; the random suffix makes
    // the address non-derivable (see funnelRegister.repository for why that is
    // load-bearing rather than cosmetic).
    funnelPlaceholderEmailDomain: process.env.FUNNEL_PLACEHOLDER_EMAIL_DOMAIN || "funnel.pregnancy101.invalid",
    // Per-account OTP guessing budget, then a lockout.
    otpMaxAttempts: Number(process.env.OTP_MAX_ATTEMPTS || 5),
    otpLockoutMinutes: Number(process.env.OTP_LOCKOUT_MINUTES || 15),
    // Pepper for hashing lead IP addresses. Falls back to the JWT secret so an
    // unset value never means "store the raw address".
    leadIpPepper: process.env.LEAD_IP_PEPPER || process.env.JSON_WEB_TOKEN_SECRET || "p101-lead-pepper",

    // ---- funnel nurture sequence -------------------------------------------
    // Three WhatsApp follow-ups to someone who finished the funnel quiz (so we
    // have her name, week and main concern) but never paid: a value message at
    // +1h, then 10% off, then a final 20% off. Stops the moment she buys.
    //
    // Inert until all three template names are set. Each stage is skipped
    // individually if its own template is missing, so a partially-approved set
    // still sends what it can rather than nothing.
    //
    // {{1}} name, {{2}} week, {{3}} demo video link, {{4}} plan link.
    // The video comes from the funnel's own demo_video_url (set in the admin
    // portal when the funnel is created), minted as an expiring per-recipient
    // link — not from config, so each funnel carries its own.
    msg91WaFunnelNurture1Template: process.env.MSG91_WA_FUNNEL_NURTURE_1_TEMPLATE,
    // {{1}} name, {{2}} week, {{3}} her concern, {{4}} 10%-off link
    msg91WaFunnelNurture2Template: process.env.MSG91_WA_FUNNEL_NURTURE_2_TEMPLATE,
    // {{1}} name, {{2}} week, {{3}} 20%-off link
    msg91WaFunnelNurture3Template: process.env.MSG91_WA_FUNNEL_NURTURE_3_TEMPLATE,


    funnelNurtureStage2DiscountPercent: Number(process.env.FUNNEL_NURTURE_STAGE2_DISCOUNT_PERCENT || 10),
    funnelNurtureStage3DiscountPercent: Number(process.env.FUNNEL_NURTURE_STAGE3_DISCOUNT_PERCENT || 20),

    // Quiet hours (IST). A pregnant woman who signs up at 11pm should not get a
    // WhatsApp at midnight because a stage came due; it waits for the morning.
    funnelNurtureSendFromHourIst: Number(process.env.FUNNEL_NURTURE_SEND_FROM_HOUR_IST || 9),
    // Until 8 PM, per the Fix Pack's rule for every funnel sequence.
    funnelNurtureSendToHourIst: Number(process.env.FUNNEL_NURTURE_SEND_TO_HOUR_IST || 20),

    // Public origin the funnel is served from, for building the links we send.
    // Falls back to the same host the expiring webinar links already use.
    funnelPublicBaseUrl: (process.env.FUNNEL_PUBLIC_BASE_URL || process.env.LINK_BASE_URL || "https://app.pregnancy101.in").replace(/\/+$/, ""),

    // ---- win-back: authorised the mandate, then cancelled before the first
    // recurring debit ---------------------------------------------------------
    //
    // Timing and templates: see "Fix Pack sequences" below.
    /**
     * Whether a HALTED mandate counts as a cancellation.
     *
     * Halted is how a mandate revoked in the UPI app reaches us, which is the
     * most likely way someone actually cancels — but it is also what repeated
     * FAILED debits produce, and "still thinking about it?" reads wrong to
     * someone whose payment merely bounced. On by default because staying
     * silent on the common case is the worse failure; set to "false" to restrict
     * the sequence to explicit cancellations.
     */
    funnelCancelNurtureIncludeHalted: (process.env.FUNNEL_CANCEL_NURTURE_INCLUDE_HALTED || "true").toLowerCase() !== "false",

    // ---- Fix Pack sequences (3 Nov): clock times, not hours ----------------
    //
    // A  signed up, did not pay:  A1 +45 min · A2 next day 19:00 (10% off)
    //                              · A3 the day after A2, 11:00 (20% off)
    // C  cancelled the AutoPay:   C1 +2 h (10% off) · C2 next day 11:00 (20% off)
    // Both offers end at midnight IST on the day they are sent ("join by tonight").
    funnelNurtureStage1Minutes: Number(process.env.FUNNEL_NURTURE_STAGE1_MINUTES || 45),
    funnelNurtureStage2At: process.env.FUNNEL_NURTURE_STAGE2_AT || "19:00",
    funnelNurtureStage3At: process.env.FUNNEL_NURTURE_STAGE3_AT || "11:00",
    funnelCancelNurtureStage1Minutes: Number(process.env.FUNNEL_CANCEL_NURTURE_STAGE1_MINUTES || 120),
    funnelCancelNurtureStage2At: process.env.FUNNEL_CANCEL_NURTURE_STAGE2_AT || "11:00",
    /**
     * Floor between any two follow-ups to one person, across A and C.
     *
     * The schedule itself spaces messages correctly when it runs on time; this
     * only stops a late pick-up (an outage, the feature switched on afterwards)
     * from firing two stages in consecutive ticks.
     */
    funnelSequenceMinGapHours: Number(process.env.FUNNEL_SEQUENCE_MIN_GAP_HOURS || 3),

    // The Fix Pack's own copy, one template per message. Each stage keeps using
    // its older template above until its new one is set, so nothing goes
    // silent while Meta reviews these.
    // A1 {{1}} name, {{2}} plan link
    msg91WaFunnelA1Template: process.env.MSG91_WA_FUNNEL_A1_TEMPLATE,
    // A2 / A3 / C1 / C2  {{1}} name, {{2}} discounted monthly price, {{3}} offer link
    msg91WaFunnelA2Template: process.env.MSG91_WA_FUNNEL_A2_TEMPLATE,
    msg91WaFunnelA3Template: process.env.MSG91_WA_FUNNEL_A3_TEMPLATE,
    msg91WaFunnelC1Template: process.env.MSG91_WA_FUNNEL_C1_TEMPLATE,
    msg91WaFunnelC2Template: process.env.MSG91_WA_FUNNEL_C2_TEMPLATE,
    // Weekly-plan versions of the four offer messages above: same variables,
    // but {{2}} is the discounted WEEKLY price and the approved wording says
    // "a week". Funnels on weekly billing never use the monthly-worded ones;
    // until a weekly one is set they fall back to the price-free legacy
    // templates (MSG91_WA_FUNNEL_NURTURE_2/3), never to "a month".
    msg91WaFunnelA2WeeklyTemplate: process.env.MSG91_WA_FUNNEL_A2_WEEKLY_TEMPLATE,
    msg91WaFunnelA3WeeklyTemplate: process.env.MSG91_WA_FUNNEL_A3_WEEKLY_TEMPLATE,
    msg91WaFunnelC1WeeklyTemplate: process.env.MSG91_WA_FUNNEL_C1_WEEKLY_TEMPLATE,
    msg91WaFunnelC2WeeklyTemplate: process.env.MSG91_WA_FUNNEL_C2_WEEKLY_TEMPLATE,

    // B  the ₹99 demo week (see funnelDemoWeekAutomation). Silent per message
    // until its template is set.
    // B1 {{1}} name, {{2}} Saturday live time, {{3}} Q&A video library link
    msg91WaFunnelB1Template: process.env.MSG91_WA_FUNNEL_B1_TEMPLATE,
    // B4 / B5 {{1}} name, {{2}} live time, {{3}} live-class page link
    msg91WaFunnelB4Template: process.env.MSG91_WA_FUNNEL_B4_TEMPLATE,
    msg91WaFunnelB5Template: process.env.MSG91_WA_FUNNEL_B5_TEMPLATE,
    // B7 {{1}} name
    msg91WaFunnelB7Template: process.env.MSG91_WA_FUNNEL_B7_TEMPLATE,
    // B8 {{1}} name, {{2}} plan start date, {{3}} monthly price
    msg91WaFunnelB8Template: process.env.MSG91_WA_FUNNEL_B8_TEMPLATE,
    // B8 for weekly plans: {{3}} is the WEEKLY price. Weekly mandates skip B8
    // until this is set rather than being told "a month".
    msg91WaFunnelB8WeeklyTemplate: process.env.MSG91_WA_FUNNEL_B8_WEEKLY_TEMPLATE,
    /**
     * Rita's Saturday live Q&A: the Fix Pack's "simple calendar of which
     * Saturday is which". The anchor is any Saturday (YYYY-MM-DD) on which the
     * FIRST time below is used; later Saturdays alternate through the list.
     * B1, B4 and B5 stay silent until the anchor is set.
     */
    funnelLiveQaAnchorSaturday: process.env.FUNNEL_LIVE_QA_ANCHOR_SATURDAY,
    funnelLiveQaTimes: (process.env.FUNNEL_LIVE_QA_TIMES || "10:00,19:00")
        .split(",").map((t) => t.trim()).filter(Boolean),
    // Where B4/B5 send her: the student app's live-class page. The Zoom link
    // itself is only created 30 minutes before the class and goes out then.
    funnelLiveClassUrl: process.env.FUNNEL_LIVE_CLASS_URL,

    // MSG91 inbound WhatsApp webhook (STOP handling). When set, the webhook URL
    // must carry ?token=<this>; MSG91 does not sign its callbacks.
    msg91InboundToken: process.env.MSG91_INBOUND_TOKEN,
    // Support alert when a class link cannot be delivered. A UTILITY template
    // with 6 body variables: student, her WhatsApp, course, class time, link,
    // reason. Unset = the alert goes as plain text, which WhatsApp only allows
    // if the support number messaged us in the last 24 hours.
    msg91WaClassLinkFailedTemplate: process.env.MSG91_WA_CLASS_LINK_FAILED_TEMPLATE,
    // The support team's WhatsApp, digits with country code.
    supportAlertWhatsapp: process.env.SUPPORT_ALERT_WHATSAPP || "918460603870",

    // ---- WhatsApp assistant (students ask on WhatsApp, answered from their data) ----
    /** MSG91 endpoint for a free-form (session) reply inside the 24-hour window. */
    msg91WaSessionUri: process.env.MSG91_WA_SESSION_URI || "https://control.msg91.com/api/v5/whatsapp/whatsapp-outbound-message/",
    whatsappAssistantModel: process.env.WHATSAPP_ASSISTANT_MODEL || "gpt-4o-mini",
    /** The student assistant (classes, links, problems): a stronger model than the one that reads short answers. */
    whatsappStudentAssistantModel: process.env.WHATSAPP_STUDENT_ASSISTANT_MODEL || "gpt-4.1",
    /**
     * The funnel a WhatsApp lead is taken through when her first message does
     * not name one (a funnel slug in the text, or "trying to conceive" words for
     * the preconception funnel, pick it instead).
     */
    /** Options in the WhatsApp funnel as tap-to-answer buttons; "false" sends numbered text only. */
    whatsappFunnelButtons: process.env.WHATSAPP_FUNNEL_BUTTONS !== "false",
    /** Questions a lead asks mid-funnel answered by the model from the funnel's facts; "false" gives only the support number. */
    whatsappFunnelQa: process.env.WHATSAPP_FUNNEL_QA !== "false",
    /** The model for those answers: stronger than the one reading answers, for careful Hindi and Marathi. */
    whatsappFunnelQaModel: process.env.WHATSAPP_FUNNEL_QA_MODEL || "gpt-4.1",
    whatsappFunnelDefaultSlug: process.env.WHATSAPP_FUNNEL_DEFAULT_SLUG || "prenatal-onwards-care",
    /**
     * While set, ONLY these numbers (comma-separated, any format) get answers,
     * from both the student assistant and the WhatsApp funnel — the team trying
     * it before everyone does. Empty = everyone.
     */
    whatsappAssistantTestPhones: (process.env.WHATSAPP_ASSISTANT_TEST_PHONES || "")
        .split(",").map((p) => p.replace(/\D/g, "").slice(-10)).filter((p) => p.length === 10),
    /** Staff number alerted when a conversation is handed to a human. */
    whatsappAssistantAlertPhone: process.env.WHATSAPP_ASSISTANT_ALERT_PHONE,
    /** Approved template for that alert: {{1}} student name, {{2}} reason. Unset = logged only. */
    msg91WaAssistantAlertTemplate: process.env.MSG91_WA_ASSISTANT_ALERT_TEMPLATE,

    /**
     * Minimum days between reactivating and the first debit of the new mandate.
     *
     * Only applies to someone who already paid the trial week, whose first debit
     * is otherwise placed on its ORIGINAL date — which may be in the past. UPI
     * Autopay requires a pre-debit notification ahead of a charge, so a start_at
     * minutes away is rejected or silently fails to debit.
     */
    funnelReactivationMinLeadDays: Number(process.env.FUNNEL_REACTIVATION_MIN_LEAD_DAYS || 1),

    // ---- Gmail inbound leads -------------------------------------------------
    // A connected mailbox is watched via Gmail push; mail from a configured
    // sender is parsed into a lead and answered with a WhatsApp template.
    gmailOauthClientId: process.env.GMAIL_OAUTH_CLIENT_ID || process.env.GOOGLE_CLIENT_ID,
    gmailOauthClientSecret: process.env.GMAIL_OAUTH_CLIENT_SECRET,
    /** Must match the redirect URI registered in the Google Cloud console exactly. */
    gmailOauthRedirectUri: process.env.GMAIL_OAUTH_REDIRECT_URI
        || `${(process.env.FUNNEL_PUBLIC_BASE_URL || "https://app.pregnancy101.in").replace(/\/+$/, "")}/api/gmail/oauth/callback`,
    /** projects/<project>/topics/<topic> that Gmail publishes change events to. */
    gmailPubsubTopic: process.env.GMAIL_PUBSUB_TOPIC,
    /**
     * The service account Google signs push requests as, and the audience it
     * signs them for. Both are checked on every push: this endpoint sends
     * WhatsApp messages, so an unauthenticated caller could message anyone.
     */
    gmailPushServiceAccount: process.env.GMAIL_PUSH_SERVICE_ACCOUNT,
    gmailPushAudience: process.env.GMAIL_PUSH_AUDIENCE,

    msg91WaInboundLeadTemplate: process.env.MSG91_WA_INBOUND_LEAD_TEMPLATE,
    /** Used when nothing in the email identifies a funnel — see funnelResolver. */
    gmailLeadDefaultFunnelSlug: process.env.GMAIL_LEAD_DEFAULT_FUNNEL_SLUG || "prenatal-onwards-program",
    gmailLeadAiModel: process.env.GMAIL_LEAD_AI_MODEL || "gpt-4o-mini",
    /** Below this the model's pick is discarded in favour of the default. */
    gmailLeadAiMinConfidence: Number(process.env.GMAIL_LEAD_AI_MIN_CONFIDENCE || 0.6),
    /**
     * Which Gmail labels the push watch covers. Comma-separated.
     *
     * INBOX by default, which means Gmail notifies us about EVERY arriving
     * message and the sender filter does the work on our side. On a personal
     * mailbox that also files a skipped row for every newsletter.
     *
     * Narrow it by creating a Gmail filter that labels mail from the trigger
     * sender, then naming that label here: Gmail then only notifies us about
     * mail that already matched. Do this AFTER setup, not before — while the
     * watch is on INBOX the diagnostic shows the real From of everything that
     * arrives, which is how you confirm what address to actually filter on.
     */
    gmailWatchLabelIds: (process.env.GMAIL_WATCH_LABEL_IDS || "INBOX")
        .split(",").map((s) => s.trim()).filter(Boolean),

    // ---- IMAP transport (replaces the Gmail API push path) -------------------
    // Reading Gmail over IMAP with an App Password avoids the whole OAuth
    // restricted-scope problem: no Google Cloud project, no consent screen, no
    // verification, and no 7-day refresh-token expiry forcing a weekly manual
    // reconnect. Polling replaces push; for enquiry email that is immaterial.
    imapHost: process.env.IMAP_HOST || "imap.gmail.com",
    imapPort: Number(process.env.IMAP_PORT || 993),
    imapUser: process.env.IMAP_USER,
    /** A Google App Password, NOT the account password. Requires 2-Step Verification. */
    imapAppPassword: process.env.IMAP_APP_PASSWORD,
    imapMailbox: process.env.IMAP_MAILBOX || "INBOX",
    /** How often to check for new mail. */
    imapPollCron: process.env.IMAP_POLL_CRON || "*/2 * * * *",
    /** Ceiling per tick, so a large backlog is drained steadily rather than at once. */
    imapMaxPerPoll: Number(process.env.IMAP_MAX_PER_POLL || 50),

    // ---- mandate length -------------------------------------------------------
    // A UPI Autopay mandate has no end date at Razorpay; total_count (number of
    // monthly debits) is the only lever, and it is per subscription rather than
    // per plan. Sizing it to the customer's due date replaces a flat 120 cycles
    // — ten years — on a product whose content arc ends at week 40.
    //
    // Months of slack past the due date before the mandate closes. A due date is
    // an estimate; ending exactly on it means a late baby meets a dead
    // subscription, and Razorpay cannot extend one — recovering needs a whole
    // new authorisation.
    funnelMandateBufferMonths: Number(process.env.FUNNEL_MANDATE_BUFFER_MONTHS || 1),
    /**
     * Floor on the number of debits. Razorpay rejects total_count below 1.
     *
     * Worth revisiting commercially: a visitor whose due date has already passed
     * still gets sold one ₹1000 cycle for a course finishing within days.
     * Blocking the monthly plan for her (and offering only the ₹99 week) is a
     * product decision, not a technical one, so this stays a floor rather than a
     * refusal.
     */
    funnelMandateMinCycles: Number(process.env.FUNNEL_MANDATE_MIN_CYCLES || 1),
    /**
     * Mandate length when the buyer has no due date on file.
     *
     * Twelve months, not the funnel's 120. A buyer with no due date is one who
     * never took the quiz, so there is nothing to size the mandate against —
     * but authorising a decade for that is exactly the thing this feature set
     * out to stop. A year is long enough that nobody is cut off mid-course and
     * short enough to be a reasonable thing to show at the UPI approval screen.
     */
    funnelMandateFallbackCycles: Number(process.env.FUNNEL_MANDATE_FALLBACK_CYCLES || 12),
    /**
     * Number of debits on a WEEKLY mandate (₹99 every week "until cancelled").
     *
     * Razorpay has no open-ended subscription, so "until cancelled" needs a
     * cap. 104 weekly debits is two years, the same for every buyer and not
     * tied to her due date. Lower it if Razorpay refuses this count for UPI
     * Autopay weekly plans.
     */
    funnelWeeklyMandateCycles: Number(process.env.FUNNEL_WEEKLY_MANDATE_CYCLES || 104),

    // ---- Funnel free bonus: day-2 thank-you video ----------------------------
    // A one-time WhatsApp sent ~48h after she pays the funnel trial (any
    // funnel — scoped by Subscription.funnel_id being set, not one hardcoded
    // slug). Unlike the nurture/cancel-nurture sequences this is not a sales
    // message and carries no discount, so it is sent WHETHER OR NOT she has
    // since cancelled: every real funnel buyer checked in production so far
    // cancelled within minutes of paying, so gating this on "still active"
    // would mean almost nobody ever receives it. It is a goodwill touch tied
    // to having paid, not to staying subscribed.
    msg91WaFunnelBonusTemplate: process.env.MSG91_WA_FUNNEL_BONUS_TEMPLATE,
    // B3 in the Fix Pack: day 2 of the demo week (day 1 = the day she paid)
    // at this IST time.
    funnelBonusAt: process.env.FUNNEL_BONUS_AT || "18:00",
    // A single fixed URL, never personalised per recipient, so the template's
    // button can be fully static — no {{1}} base-plus-token the way the
    // expiring links need. Kept in config rather than hardcoded so swapping
    // the playlist later needs no redeploy, only an env change.
    funnelBonusVideoUrl: process.env.FUNNEL_BONUS_VIDEO_URL
        || "https://www.youtube.com/playlist?list=PLZ0RgFG-IgSw",

    // Sunday Partner Yoga bonus: two static templates (link inline, no
    // variables), alternated per student. Silent until both are set.
    msg91WaPartnerYoga1Template: process.env.MSG91_WA_PARTNER_YOGA_1_TEMPLATE,
    msg91WaPartnerYoga2Template: process.env.MSG91_WA_PARTNER_YOGA_2_TEMPLATE,
    // Where each routine's button lands. Sent as a per-student expiring link,
    // so the templates' URL button must be approved as <LINK_BASE_URL>/r/{{1}}.
    partnerYogaRoutine1Url: process.env.PARTNER_YOGA_ROUTINE_1_URL
        || "https://event.webinarjam.com/k50r1k/register/209omwugl",
    partnerYogaRoutine2Url: process.env.PARTNER_YOGA_ROUTINE_2_URL
        || "https://event.webinarjam.com/k50r1k/register/3g085puyx",

    // Meta Conversions API: the funnel's sign-up, ₹99 and first-month events,
    // sent from the server so a UPI hand-off that never returns to the browser
    // still counts. Silent until the access token is set (Events Manager >
    // dataset > Settings > Conversions API). The test code routes events to
    // Events Manager's Test events tab instead of the live dataset.
    metaPixelId: process.env.META_PIXEL_ID || "1257723954101468",
    metaCapiAccessToken: process.env.META_CAPI_ACCESS_TOKEN,
    metaCapiTestEventCode: process.env.META_CAPI_TEST_EVENT_CODE
}

export const razorpayConfig = {
    key_id: env.razorpayKeyId as string,
    key_secret: env.razorpayKeySecret as string
}
