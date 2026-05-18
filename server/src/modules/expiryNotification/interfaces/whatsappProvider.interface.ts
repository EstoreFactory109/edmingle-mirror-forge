export interface WhatsappSendInput {
    phoneNumber: string;
    studentName: string;
    courseName: string;
    expiryDate: string;
    paymentLink: string;
    correlationId: string;
}

export interface WhatsappSendResult {
    success: boolean;
    providerName: string;
    providerResponse?: unknown;
    errorMessage?: string;
}

export interface IWhatsappProvider {
    readonly name: string;
    send(input: WhatsappSendInput): Promise<WhatsappSendResult>;
}
