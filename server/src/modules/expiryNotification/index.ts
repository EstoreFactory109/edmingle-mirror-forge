import { env } from '@/config/configurations';
import { EXPIRY_NOTIFICATION_CONSTANTS } from './constants/expiryNotification.constants';
import { ExpiryNotificationRepository } from './repositories/expiryNotification.repository';
import { HttpGatewayWhatsappProvider } from './providers/httpGatewayWhatsapp.provider';
import { MockWhatsappProvider } from './providers/mockWhatsapp.provider';
import { RenewalPaymentLinkBuilder } from './services/renewalPaymentLink.builder';
import {
    ExpiryNotificationService,
    buildDefaultServiceConfig
} from './services/expiryNotification.service';
import type { IWhatsappProvider } from './interfaces/whatsappProvider.interface';

let cachedService: ExpiryNotificationService | null = null;

function selectProvider(): IWhatsappProvider {
    const mode = (process.env.EXPIRY_NOTIFICATION_PROVIDER || 'http_gateway').toLowerCase();
    if (mode === 'mock') {
        return new MockWhatsappProvider();
    }
    const baseUri = env.whatsappApiMessageBaseUri;
    const apiToken = env.whatsappApiMessageToken;
    const phoneNumberId = env.whatsappApiMessagePhoneNumberId;
    const templateId = env.whatsappApiMessageCourseExpireRemainderTemplateId;
    if (!baseUri || !apiToken || !phoneNumberId || !templateId) {
        // Boot-time fallback to mock keeps app from crashing in non-prod envs.
        return new MockWhatsappProvider();
    }
    return new HttpGatewayWhatsappProvider({
        baseUri,
        apiToken,
        phoneNumberId,
        templateId
    });
}

function readNumber(envVar: string | undefined, fallback: number): number {
    const parsed = Number(envVar);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

export function buildExpiryNotificationService(): ExpiryNotificationService {
    if (cachedService) return cachedService;

    const baseUrl =
        process.env.FRONTEND_URL ||
        process.env.CLIENT_BASE_URI ||
        process.env.CLIENT_URL ||
        'http://localhost:8080';

    const repository = new ExpiryNotificationRepository();
    const paymentLinkBuilder = new RenewalPaymentLinkBuilder(baseUrl);
    const whatsappProvider = selectProvider();

    const config = buildDefaultServiceConfig({
        timezone: process.env.EXPIRY_NOTIFICATION_TZ || EXPIRY_NOTIFICATION_CONSTANTS.DEFAULT_TIMEZONE,
        daysBeforeExpiry: readNumber(
            process.env.EXPIRY_NOTIFICATION_DAYS_BEFORE,
            EXPIRY_NOTIFICATION_CONSTANTS.DEFAULT_DAYS_BEFORE_EXPIRY
        ),
        batchSize: readNumber(
            process.env.EXPIRY_NOTIFICATION_BATCH_SIZE,
            EXPIRY_NOTIFICATION_CONSTANTS.DEFAULT_BATCH_SIZE
        ),
        notificationType: 'subscription_expiry_3d'
    });

    cachedService = new ExpiryNotificationService(repository, whatsappProvider, paymentLinkBuilder, config);
    return cachedService;
}

export function resetExpiryNotificationServiceCache(): void {
    cachedService = null;
}

export { ExpiryNotificationService } from './services/expiryNotification.service';
export { ExpiryNotificationRepository } from './repositories/expiryNotification.repository';
