import type { IPaymentLinkBuilder, PaymentLinkBuildInput } from '../interfaces/paymentLinkBuilder.interface';

export class RenewalPaymentLinkBuilder implements IPaymentLinkBuilder {
    constructor(private readonly baseUrl: string) {}

    build(input: PaymentLinkBuildInput): string {
        const params = new URLSearchParams({
            enrollmentId: input.enrollmentId,
            courseId: input.courseId,
            studentId: input.studentId,
            renew: 'true'
        });
        if (input.pricingPlanId && input.pricingPlanId.trim() !== '') {
            params.append('pricingPlanId', input.pricingPlanId);
        }
        return `${this.baseUrl.replace(/\/$/, '')}/renew?${params.toString()}`;
    }
}
