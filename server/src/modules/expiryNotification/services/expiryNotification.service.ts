import type { IWhatsappProvider } from '../interfaces/whatsappProvider.interface';
import type { IPaymentLinkBuilder } from '../interfaces/paymentLinkBuilder.interface';
import { ExpiryNotificationRepository } from '../repositories/expiryNotification.repository';
import {
    BatchRunSummary,
    EligibleEnrollmentDTO,
    ProcessNotificationInput,
    ProcessNotificationOutcome
} from '../dto/expiryNotification.dto';
import { EXPIRY_NOTIFICATION_CONSTANTS, LOG_TAGS } from '../constants/expiryNotification.constants';
import { computeTargetDayWindow, expiryDateToKey, formatExpiryForMessage } from '../utils/dateRange';
import { formatPhoneNumber } from '../utils/phoneFormatter';
import { retryWithBackoff } from '../utils/retryWithBackoff';
import { slog } from '../utils/structuredLog';
import { newCorrelationId } from '../utils/correlation';

export interface ExpiryNotificationServiceConfig {
    timezone: string;
    daysBeforeExpiry: number;
    batchSize: number;
    retryDelaysMs: readonly number[];
    defaultCountryCode: string;
    localNumberLength: number;
    notificationType: 'subscription_expiry_3d' | 'subscription_expiry_1d';
}

export class ExpiryNotificationService {
    constructor(
        private readonly repository: ExpiryNotificationRepository,
        private readonly whatsappProvider: IWhatsappProvider,
        private readonly paymentLinkBuilder: IPaymentLinkBuilder,
        private readonly config: ExpiryNotificationServiceConfig
    ) {}

    public getProviderName(): string {
        return this.whatsappProvider.name;
    }

    public async runDailyBatch(): Promise<BatchRunSummary> {
        const correlationId = newCorrelationId();
        const startedAt = new Date();
        const window = computeTargetDayWindow(startedAt, this.config.daysBeforeExpiry, this.config.timezone);

        slog.info(LOG_TAGS.CRON_STARTED, {
            correlationId,
            notificationType: this.config.notificationType,
            timezone: this.config.timezone,
            daysBeforeExpiry: this.config.daysBeforeExpiry,
            targetDate: window.yyyymmdd,
            provider: this.whatsappProvider.name
        });

        const summary: BatchRunSummary = {
            correlationId,
            notificationType: this.config.notificationType,
            totalEligible: 0,
            sent: 0,
            skippedDuplicate: 0,
            skippedInvalidPhone: 0,
            failed: 0,
            startedAt,
            finishedAt: startedAt
        };

        try {
            const stream = this.repository.streamEligibleEnrollments({
                rangeStart: window.start,
                rangeEnd: window.end,
                batchSize: this.config.batchSize
            });

            for await (const batch of stream) {
                summary.totalEligible += batch.length;
                slog.info(LOG_TAGS.USERS_FOUND, {
                    correlationId,
                    batchSize: batch.length,
                    runningTotal: summary.totalEligible
                });

                const results = await Promise.allSettled(
                    batch.map(eligible =>
                        this.processOne({
                            eligible,
                            notificationType: this.config.notificationType,
                            correlationId
                        })
                    )
                );

                for (const r of results) {
                    if (r.status === 'rejected') {
                        summary.failed += 1;
                        continue;
                    }
                    switch (r.value.outcome) {
                        case 'sent': summary.sent += 1; break;
                        case 'skipped_duplicate': summary.skippedDuplicate += 1; break;
                        case 'skipped_invalid_phone': summary.skippedInvalidPhone += 1; break;
                        case 'failed': summary.failed += 1; break;
                    }
                }
            }

            summary.finishedAt = new Date();
            slog.info(LOG_TAGS.CRON_COMPLETED, {
                correlationId,
                totalEligible: summary.totalEligible,
                sent: summary.sent,
                skippedDuplicate: summary.skippedDuplicate,
                skippedInvalidPhone: summary.skippedInvalidPhone,
                failed: summary.failed,
                durationMs: summary.finishedAt.getTime() - summary.startedAt.getTime()
            });
            return summary;
        } catch (error: any) {
            summary.finishedAt = new Date();
            slog.error(LOG_TAGS.CRON_FAILED, {
                correlationId,
                errorMessage: error?.message ?? String(error)
            });
            return summary;
        }
    }

    private async processOne(input: ProcessNotificationInput): Promise<ProcessNotificationOutcome> {
        const { eligible, correlationId, notificationType } = input;

        const phone = formatPhoneNumber(
            eligible.studentPhone,
            this.config.defaultCountryCode,
            this.config.localNumberLength
        );
        if (!phone.formatted) {
            slog.warn(LOG_TAGS.INVALID_PHONE_SKIPPED, {
                correlationId,
                enrollmentId: String(eligible.enrollmentId),
                reason: phone.reason
            });
            return { outcome: 'skipped_invalid_phone' };
        }

        let paymentLink: string;
        try {
            paymentLink = this.paymentLinkBuilder.build({
                enrollmentId: String(eligible.enrollmentId),
                courseId: String(eligible.courseId),
                pricingPlanId: eligible.pricingPlanId ? String(eligible.pricingPlanId) : undefined,
                studentId: String(eligible.studentId)
            });
        } catch (error: any) {
            slog.error(LOG_TAGS.PAYMENT_LINK_FAILED, {
                correlationId,
                enrollmentId: String(eligible.enrollmentId),
                errorMessage: error?.message ?? String(error)
            });
            return { outcome: 'failed', errorMessage: 'payment_link_build_failed' };
        }

        const expiryKey = expiryDateToKey(eligible.expiryDate, this.config.timezone);
        const notificationKey = `${String(eligible.studentId)}:${String(eligible.courseId)}:${expiryKey}:${notificationType}`;

        const reserved = await this.repository.reserveSlot({
            studentId: eligible.studentId,
            courseId: eligible.courseId,
            enrollmentId: eligible.enrollmentId,
            expiryDate: eligible.expiryDate,
            notificationType,
            notificationKey,
            whatsappNumber: phone.formatted,
            paymentLink,
            correlationId
        });

        if (!reserved.isNew) {
            const existing = reserved.notification;
            if (existing.sent_status === 'sent') {
                slog.info(LOG_TAGS.DUPLICATE_SKIPPED, {
                    correlationId,
                    enrollmentId: String(eligible.enrollmentId),
                    existingNotificationId: String(existing._id),
                    sentAt: existing.sent_at
                });
                return { outcome: 'skipped_duplicate' };
            }
            slog.warn('expiry-notification.slot.contention', {
                correlationId,
                enrollmentId: String(eligible.enrollmentId),
                existingStatus: existing.sent_status
            });
            return { outcome: 'skipped_duplicate' };
        }

        const studentName = `${eligible.studentFirstName} ${eligible.studentLastName}`.trim() || 'Student';
        const sendInput = {
            phoneNumber: phone.formatted,
            studentName,
            courseName: eligible.courseTitle || 'your course',
            expiryDate: formatExpiryForMessage(eligible.expiryDate, this.config.timezone),
            paymentLink,
            correlationId
        };

        try {
            const attemptOutcome = await retryWithBackoff(
                () => this.whatsappProvider.send(sendInput),
                v => v.success,
                {
                    delaysMs: this.config.retryDelaysMs,
                    onAttempt: (attempt, delayMs) =>
                        slog.info(LOG_TAGS.RETRY_ATTEMPT, {
                            correlationId,
                            enrollmentId: String(eligible.enrollmentId),
                            attempt,
                            delayMs
                        }),
                    onError: (attempt, error) =>
                        slog.warn(LOG_TAGS.PROVIDER_FAILED, {
                            correlationId,
                            enrollmentId: String(eligible.enrollmentId),
                            attempt,
                            errorMessage: (error as Error)?.message ?? String(error)
                        })
                }
            );

            const result = attemptOutcome.result;
            if (result.success) {
                await this.repository.markSent(
                    reserved.notification._id,
                    result.providerName,
                    result.providerResponse,
                    attemptOutcome.attempts
                );
                slog.info(LOG_TAGS.NOTIFICATION_SENT, {
                    correlationId,
                    enrollmentId: String(eligible.enrollmentId),
                    notificationId: String(reserved.notification._id),
                    attempts: attemptOutcome.attempts,
                    provider: result.providerName
                });
                return { outcome: 'sent', notificationId: String(reserved.notification._id) };
            }

            await this.repository.markFailed(
                reserved.notification._id,
                result.providerName,
                result.providerResponse,
                attemptOutcome.attempts,
                result.errorMessage ?? 'provider_returned_failure'
            );
            slog.error(LOG_TAGS.NOTIFICATION_FAILED, {
                correlationId,
                enrollmentId: String(eligible.enrollmentId),
                notificationId: String(reserved.notification._id),
                attempts: attemptOutcome.attempts,
                errorMessage: result.errorMessage
            });
            return { outcome: 'failed', errorMessage: result.errorMessage ?? 'send_failed' };
        } catch (error: any) {
            const errorMessage = error?.message ?? String(error);
            await this.repository.markFailed(
                reserved.notification._id,
                this.whatsappProvider.name,
                undefined,
                this.config.retryDelaysMs.length,
                errorMessage
            );
            slog.error(LOG_TAGS.NOTIFICATION_FAILED, {
                correlationId,
                enrollmentId: String(eligible.enrollmentId),
                notificationId: String(reserved.notification._id),
                errorMessage
            });
            return { outcome: 'failed', errorMessage };
        }
    }
}

export function buildDefaultServiceConfig(overrides: Partial<ExpiryNotificationServiceConfig> = {}): ExpiryNotificationServiceConfig {
    return {
        timezone: overrides.timezone ?? EXPIRY_NOTIFICATION_CONSTANTS.DEFAULT_TIMEZONE,
        daysBeforeExpiry: overrides.daysBeforeExpiry ?? EXPIRY_NOTIFICATION_CONSTANTS.DEFAULT_DAYS_BEFORE_EXPIRY,
        batchSize: overrides.batchSize ?? EXPIRY_NOTIFICATION_CONSTANTS.DEFAULT_BATCH_SIZE,
        retryDelaysMs: overrides.retryDelaysMs ?? EXPIRY_NOTIFICATION_CONSTANTS.RETRY_DELAYS_MS,
        defaultCountryCode: overrides.defaultCountryCode ?? EXPIRY_NOTIFICATION_CONSTANTS.DEFAULT_COUNTRY_CODE,
        localNumberLength: overrides.localNumberLength ?? EXPIRY_NOTIFICATION_CONSTANTS.LOCAL_NUMBER_LENGTH,
        notificationType: overrides.notificationType ?? 'subscription_expiry_3d'
    };
}
