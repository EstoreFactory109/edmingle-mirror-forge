import axios, { AxiosInstance } from 'axios';
import type { IWhatsappProvider, WhatsappSendInput, WhatsappSendResult } from '../interfaces/whatsappProvider.interface';
import { EXPIRY_NOTIFICATION_CONSTANTS } from '../constants/expiryNotification.constants';

export interface HttpGatewayWhatsappConfig {
    baseUri: string;
    apiToken: string;
    phoneNumberId: string;
    templateId: string;
    timeoutMs?: number;
}

export class HttpGatewayWhatsappProvider implements IWhatsappProvider {
    public readonly name = EXPIRY_NOTIFICATION_CONSTANTS.PROVIDER_HTTP_GATEWAY;
    private readonly config: HttpGatewayWhatsappConfig;
    private readonly client: AxiosInstance;

    constructor(config: HttpGatewayWhatsappConfig, client?: AxiosInstance) {
        this.config = config;
        this.client = client ?? axios.create({ timeout: config.timeoutMs ?? 15_000 });
    }

    async send(input: WhatsappSendInput): Promise<WhatsappSendResult> {
        const params = {
            apiToken: this.config.apiToken,
            phone_number_id: this.config.phoneNumberId,
            template_id: this.config.templateId,
            'templateVariable-paymentlink-1': input.paymentLink,
            phone_number: input.phoneNumber
        };

        try {
            const response = await this.client.get(this.config.baseUri, {
                params,
                headers: { 'Content-Type': 'application/json' }
            });
            const data = response.data;
            const httpOk = response.status >= 200 && response.status < 300;
            const bodyError = data && (data.success === false || data.error);
            if (httpOk && !bodyError) {
                return { success: true, providerName: this.name, providerResponse: this.sanitize(data) };
            }
            return {
                success: false,
                providerName: this.name,
                providerResponse: this.sanitize(data),
                errorMessage: bodyError ? (data?.message || 'gateway_returned_error') : `http_status_${response.status}`
            };
        } catch (error: any) {
            return {
                success: false,
                providerName: this.name,
                providerResponse: this.sanitize(error?.response?.data),
                errorMessage: error?.message ?? 'unknown_provider_error'
            };
        }
    }

    private sanitize(payload: unknown): unknown {
        if (payload === null || payload === undefined) return undefined;
        try {
            const json = JSON.stringify(payload);
            return json.length > 4_000 ? json.slice(0, 4_000) : JSON.parse(json);
        } catch {
            return String(payload).slice(0, 4_000);
        }
    }
}
