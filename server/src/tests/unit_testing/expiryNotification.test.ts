/**
 * Unit tests for the subscription-expiry WhatsApp reminder module.
 * Run: pnpm tsx server/src/tests/unit_testing/expiryNotification.test.ts
 *
 * Matches the existing scriptlet test style in this folder — assertion fns
 * that print pass/fail. No Jest/Vitest dependency.
 */

import { formatPhoneNumber } from '@/modules/expiryNotification/utils/phoneFormatter';
import { computeTargetDayWindow, expiryDateToKey } from '@/modules/expiryNotification/utils/dateRange';
import { retryWithBackoff } from '@/modules/expiryNotification/utils/retryWithBackoff';
import { RenewalPaymentLinkBuilder } from '@/modules/expiryNotification/services/renewalPaymentLink.builder';
import { MockWhatsappProvider } from '@/modules/expiryNotification/providers/mockWhatsapp.provider';
import { ExpiryNotificationService, buildDefaultServiceConfig } from '@/modules/expiryNotification/services/expiryNotification.service';
import type { ExpiryNotificationRepository, ReserveSlotInput, ReserveSlotResult } from '@/modules/expiryNotification/repositories/expiryNotification.repository';
import type { EligibleEnrollmentDTO } from '@/modules/expiryNotification/dto/expiryNotification.dto';
import { Types } from 'mongoose';

let passed = 0;
let failed = 0;

function assert(name: string, condition: boolean, detail?: unknown) {
    if (condition) {
        passed++;
        console.log(`  ✓ ${name}`);
    } else {
        failed++;
        console.error(`  ✗ ${name}${detail !== undefined ? ' — ' + JSON.stringify(detail) : ''}`);
    }
}

function group(name: string, body: () => Promise<void> | void) {
    console.log(`\n[${name}]`);
    return Promise.resolve().then(body);
}

class InMemoryRepository {
    rows = new Map<string, any>();
    sent: any[] = [];
    failed: any[] = [];

    reserveSlot(input: ReserveSlotInput): Promise<ReserveSlotResult> {
        const existing = this.rows.get(input.notificationKey);
        if (existing) return Promise.resolve({ isNew: false, notification: existing } as unknown as ReserveSlotResult);
        const created = {
            _id: new Types.ObjectId(),
            ...input,
            student_id: input.studentId,
            course_id: input.courseId,
            enrollment_id: input.enrollmentId,
            expiry_date: input.expiryDate,
            notification_type: input.notificationType,
            notification_key: input.notificationKey,
            whatsapp_number: input.whatsappNumber,
            payment_link: input.paymentLink,
            sent_status: 'pending',
            retry_count: 0,
            correlation_id: input.correlationId
        };
        this.rows.set(input.notificationKey, created);
        return Promise.resolve({ isNew: true, notification: created } as unknown as ReserveSlotResult);
    }
    markSent(id: any, providerName: string, providerResponse: unknown, attempts: number) {
        for (const row of this.rows.values()) {
            if (String(row._id) === String(id)) {
                row.sent_status = 'sent'; row.provider_name = providerName;
                row.provider_response = providerResponse; row.retry_count = attempts;
                row.sent_at = new Date();
                this.sent.push(row);
            }
        }
        return Promise.resolve();
    }
    markFailed(id: any, providerName: string, providerResponse: unknown, attempts: number, errorMessage: string) {
        for (const row of this.rows.values()) {
            if (String(row._id) === String(id)) {
                row.sent_status = 'failed'; row.provider_name = providerName;
                row.provider_response = providerResponse; row.retry_count = attempts;
                row.error_message = errorMessage;
                this.failed.push(row);
            }
        }
        return Promise.resolve();
    }
    markSkipped() { return Promise.resolve(); }

    async *streamEligibleEnrollments({ batchSize }: { batchSize: number }): AsyncGenerator<EligibleEnrollmentDTO[]> {
        const all = (this as any)._stub ?? [];
        for (let i = 0; i < all.length; i += batchSize) yield all.slice(i, i + batchSize);
    }
}

function makeEligible(overrides: Partial<EligibleEnrollmentDTO> = {}): EligibleEnrollmentDTO {
    return {
        enrollmentId: new Types.ObjectId(),
        studentId: new Types.ObjectId(),
        courseId: new Types.ObjectId(),
        pricingPlanId: undefined,
        studentFirstName: 'Test',
        studentLastName: 'Student',
        studentPhone: '9999999999',
        courseTitle: 'Test Course',
        expiryDate: new Date('2026-05-21T00:00:00Z'),
        ...overrides
    };
}

(async function main() {
    await group('phoneFormatter', () => {
        assert('null returns null', formatPhoneNumber(null).formatted === null);
        assert('empty returns null', formatPhoneNumber('').formatted === null);
        assert('non-numeric returns null', formatPhoneNumber('abc1234567').formatted === null);
        assert('10-digit gets +91 prefix', formatPhoneNumber('9876543210').formatted === '919876543210');
        assert('already-prefixed left as-is', formatPhoneNumber('919876543210').formatted === '919876543210');
        assert('spaces/dashes stripped', formatPhoneNumber('+91 98765-43210').formatted === '919876543210');
        assert('too short rejected', formatPhoneNumber('12345').formatted === null);
        assert('too long rejected', formatPhoneNumber('1234567890123456').formatted === null);
        assert('respects custom country code', formatPhoneNumber('1712345678', '880', 10).formatted === '8801712345678');
    });

    await group('dateRange', () => {
        const now = new Date('2026-05-18T13:00:00Z');
        const w = computeTargetDayWindow(now, 3, 'Asia/Kolkata');
        assert('target = today+3 in Kolkata tz', w.yyyymmdd === '2026-05-21', { got: w.yyyymmdd });
        assert('range start == end-1day', (w.end.getTime() - w.start.getTime()) === 24 * 60 * 60 * 1000);
        const key = expiryDateToKey(new Date('2026-05-21T18:30:00Z'), 'Asia/Kolkata');
        assert('expiryDateToKey returns Kolkata-local date', key === '2026-05-22', { got: key });
    });

    await group('retryWithBackoff', async () => {
        let attempts = 0;
        const outcome = await retryWithBackoff(
            async () => { attempts++; return { success: attempts === 2 }; },
            v => v.success,
            { delaysMs: [0, 10, 50] }
        );
        assert('returns success on attempt 2', outcome.result.success === true, { attempts });
        assert('reports correct attempt count', outcome.attempts === 2, { reported: outcome.attempts });

        let attempts2 = 0;
        const outcome2 = await retryWithBackoff(
            async () => { attempts2++; return { success: false }; },
            v => v.success,
            { delaysMs: [0, 5, 10] }
        );
        assert('exhausts all retries on persistent failure', attempts2 === 3, { attempts: attempts2 });
        assert('outcome.attempts == max on failure', outcome2.attempts === 3);
    });

    await group('RenewalPaymentLinkBuilder', () => {
        const b = new RenewalPaymentLinkBuilder('https://app.test.com');
        const link = b.build({ enrollmentId: 'e1', courseId: 'c1', studentId: 's1' });
        assert('builds renew link with required params', link.startsWith('https://app.test.com/renew?'));
        assert('contains enrollmentId', link.includes('enrollmentId=e1'));
        assert('contains renew=true', link.includes('renew=true'));
        assert('omits pricingPlanId when empty',
            !b.build({ enrollmentId: 'e', courseId: 'c', studentId: 's', pricingPlanId: '' }).includes('pricingPlanId'));
        assert('includes pricingPlanId when present',
            b.build({ enrollmentId: 'e', courseId: 'c', studentId: 's', pricingPlanId: 'p1' }).includes('pricingPlanId=p1'));
        assert('strips trailing slash from baseUrl',
            new RenewalPaymentLinkBuilder('https://app.test.com/').build({ enrollmentId: 'e', courseId: 'c', studentId: 's' })
                .startsWith('https://app.test.com/renew?'));
    });

    await group('ExpiryNotificationService (with mocks)', async () => {
        const repo = new InMemoryRepository();
        const provider = new MockWhatsappProvider();
        const builder = new RenewalPaymentLinkBuilder('https://app.test.com');
        const config = buildDefaultServiceConfig({ batchSize: 10, retryDelaysMs: [0] });
        const svc = new ExpiryNotificationService(repo as any as ExpiryNotificationRepository, provider, builder, config);

        const e1 = makeEligible();
        const e2 = makeEligible({ studentPhone: 'abc' }); // invalid phone
        (repo as any)._stub = [e1, e2];

        const summary = await svc.runDailyBatch();
        assert('totalEligible = 2', summary.totalEligible === 2, summary);
        assert('sent = 1', summary.sent === 1, summary);
        assert('skippedInvalidPhone = 1', summary.skippedInvalidPhone === 1, summary);
        assert('mock provider received 1 message', provider.sentMessages.length === 1);

        // Duplicate prevention: run again — same enrollments, no new sends
        (repo as any)._stub = [e1, e2];
        const summary2 = await svc.runDailyBatch();
        assert('rerun: sent = 0', summary2.sent === 0, summary2);
        assert('rerun: skippedDuplicate = 1', summary2.skippedDuplicate === 1, summary2);
        assert('mock provider still only 1 message after rerun', provider.sentMessages.length === 1);
    });

    await group('Retry + provider failure path', async () => {
        const repo = new InMemoryRepository();
        const provider = new MockWhatsappProvider({ failurePhoneSuffixes: ['0000'] });
        const builder = new RenewalPaymentLinkBuilder('https://app.test.com');
        const config = buildDefaultServiceConfig({ batchSize: 10, retryDelaysMs: [0, 1, 1] });
        const svc = new ExpiryNotificationService(repo as any as ExpiryNotificationRepository, provider, builder, config);

        const e = makeEligible({ studentPhone: '9999990000' });
        (repo as any)._stub = [e];

        const summary = await svc.runDailyBatch();
        assert('persistent failure recorded as failed', summary.failed === 1, summary);
        assert('failed row written to repo', repo.failed.length === 1);
        assert('retry_count reflects all 3 attempts', repo.failed[0].retry_count === 3);
    });

    console.log(`\n=== ${passed} passed, ${failed} failed ===`);
    process.exit(failed === 0 ? 0 : 1);
})();
