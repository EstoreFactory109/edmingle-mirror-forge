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
    googleClientID: process.env.GOOGLE_CLIENT_ID,
    googleClientSecret: process.env.GOOGLE_CLIENT_SECRET,
    razorpayKeyId: process.env.RAZORPAY_KEY_ID,
    razorpayKeySecret: process.env.RAZORPAY_KEY_SECRET,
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
    // Fixed part of every webinar URL, shared by the template's button. A WhatsApp
    // URL button is <base>/{{1}}, so we send only the trailing segment of
    // webinar_link as the button value. Must match the template's button URL, minus
    // the "/{{1}}". Trailing slashes are ignored.
    msg91WaWebinarButtonBaseUrl:
        process.env.MSG91_WA_WEBINAR_BUTTON_BASE_URL || "https://event.webinarjam.com/k50r1k/register",
    // Multi-webinar reminder template, used when a schedule's webinar_link points at a
    // page listing several webinars instead of one webinar. Same shape as the template
    // above (no body variables, one "Join Now" URL button) — it exists only because that
    // page sits under a DIFFERENT base URL, and a template's button base is fixed at
    // approval time.
    msg91WaWebinarMultiTemplate: process.env.MSG91_WA_WEBINAR_MULTI_TEMPLATE,
    // Fixed part of the multi-webinar page URL, shared by that template's button.
    // Must match its button URL minus the "/{{1}}". Trailing slashes are ignored.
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
    // Permanent extra-class Q&A question-form reminder. 7 body vars:
    // {{1}} day, {{2}} day, {{3}} start, {{4}} end, {{5}} day, {{6}} cutoff, {{7}} form link.
    // Sent 9 AM IST, 2 days before each session, to the class's selected students.
    msg91WaQaFormTemplate: process.env.MSG91_WA_QA_FORM_TEMPLATE,
    // Template language code as configured in MSG91 (e.g. en, en_US).
    msg91WaLang: process.env.MSG91_WA_LANG || "en_US"
}

export const razorpayConfig = {
    key_id: env.razorpayKeyId as string,
    key_secret: env.razorpayKeySecret as string
}
