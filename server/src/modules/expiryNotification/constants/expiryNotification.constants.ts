export const EXPIRY_NOTIFICATION_CONSTANTS = {
    DEFAULT_DAYS_BEFORE_EXPIRY: 3,
    DEFAULT_BATCH_SIZE: 100,
    DEFAULT_TIMEZONE: 'Asia/Kolkata',
    DEFAULT_CRON_EXPRESSION: '30 19 * * *',
    MAX_RETRY_ATTEMPTS: 3,
    RETRY_DELAYS_MS: [0, 5_000, 15_000] as const,
    DEFAULT_COUNTRY_CODE: '91',
    LOCAL_NUMBER_LENGTH: 10,
    NOTIFICATION_TYPE_3D: 'subscription_expiry_3d',
    NOTIFICATION_TYPE_1D: 'subscription_expiry_1d',
    PROVIDER_HTTP_GATEWAY: 'http_gateway',
    PROVIDER_MOCK: 'mock'
} as const;

export const LOG_TAGS = {
    CRON_STARTED: 'expiry-notification.cron.started',
    CRON_COMPLETED: 'expiry-notification.cron.completed',
    CRON_FAILED: 'expiry-notification.cron.failed',
    USERS_FOUND: 'expiry-notification.users.found',
    NOTIFICATION_SENT: 'expiry-notification.sent',
    NOTIFICATION_FAILED: 'expiry-notification.failed',
    DUPLICATE_SKIPPED: 'expiry-notification.duplicate.skipped',
    INVALID_PHONE_SKIPPED: 'expiry-notification.invalid_phone.skipped',
    PAYMENT_LINK_FAILED: 'expiry-notification.payment_link.failed',
    PROVIDER_FAILED: 'expiry-notification.provider.failed',
    RETRY_ATTEMPT: 'expiry-notification.retry.attempt'
} as const;
