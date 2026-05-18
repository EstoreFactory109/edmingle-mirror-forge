import type { IWhatsappProvider, WhatsappSendInput, WhatsappSendResult } from '../interfaces/whatsappProvider.interface';
import { EXPIRY_NOTIFICATION_CONSTANTS } from '../constants/expiryNotification.constants';
import { slog } from '../utils/structuredLog';

export interface MockWhatsappProviderOptions {
    failurePhoneSuffixes?: string[];
}

export class MockWhatsappProvider implements IWhatsappProvider {
    public readonly name = EXPIRY_NOTIFICATION_CONSTANTS.PROVIDER_MOCK;
    private readonly failurePhoneSuffixes: string[];
    public readonly sentMessages: WhatsappSendInput[] = [];

    constructor(options: MockWhatsappProviderOptions = {}) {
        this.failurePhoneSuffixes = options.failurePhoneSuffixes ?? [];
    }

    async send(input: WhatsappSendInput): Promise<WhatsappSendResult> {
        const shouldFail = this.failurePhoneSuffixes.some(s => input.phoneNumber.endsWith(s));
        if (shouldFail) {
            slog.warn('expiry-notification.provider.mock.fail', {
                correlationId: input.correlationId,
                phoneNumber: this.mask(input.phoneNumber)
            });
            return { success: false, providerName: this.name, errorMessage: 'mock_forced_failure' };
        }

        this.sentMessages.push(input);
        slog.info('expiry-notification.provider.mock.send', {
            correlationId: input.correlationId,
            phoneNumber: this.mask(input.phoneNumber),
            paymentLink: input.paymentLink,
            expiryDate: input.expiryDate
        });
        return {
            success: true,
            providerName: this.name,
            providerResponse: { mock: true, deliveredAt: new Date().toISOString() }
        };
    }

    private mask(phone: string): string {
        if (phone.length <= 4) return '***';
        return `${phone.slice(0, 2)}***${phone.slice(-2)}`;
    }
}
