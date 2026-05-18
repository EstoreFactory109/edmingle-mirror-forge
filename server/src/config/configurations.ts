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

    // Expiry-notification module (3-day WhatsApp reminder cron)
    expiryNotificationProvider: process.env.EXPIRY_NOTIFICATION_PROVIDER,
    expiryNotificationCron: process.env.EXPIRY_NOTIFICATION_CRON,
    expiryNotificationTimezone: process.env.EXPIRY_NOTIFICATION_TZ,
    expiryNotificationDaysBefore: process.env.EXPIRY_NOTIFICATION_DAYS_BEFORE,
    expiryNotificationBatchSize: process.env.EXPIRY_NOTIFICATION_BATCH_SIZE,
    expiryNotificationDisabled: process.env.EXPIRY_NOTIFICATION_DISABLED,
    expiryNotificationTestEnabled: process.env.EXPIRY_NOTIFICATION_TEST_ENABLED,
    expiryNotificationTestToken: process.env.EXPIRY_NOTIFICATION_TEST_TOKEN
}

export const razorpayConfig = {
    key_id: env.razorpayKeyId as string,
    key_secret: env.razorpayKeySecret as string
}
