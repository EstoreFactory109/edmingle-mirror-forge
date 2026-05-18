export interface PaymentLinkBuildInput {
    enrollmentId: string;
    courseId: string;
    pricingPlanId?: string;
    studentId: string;
}

export interface IPaymentLinkBuilder {
    build(input: PaymentLinkBuildInput): string;
}
