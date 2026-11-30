import RazorpaySubscription from "@/models/Payments/subscription.model";
import MandateDebitAudit from "@/models/Payments/mandate_debit_audit.model";
import Payment from "@/models/Payments/payments.model";
import PaymentTransaction from "@/models/Payments/payment_transactions.model";
import Enrollment from "@/models/EnrollmentAndStudentManagement/enrollments.model";
import Funnel from "@/models/Funnel/funnel.model";
import logger from "@/utils/logger";
import serviceResponse from "@/utils/serviceResponse";
import { env } from "@/config/configurations";
import { IRazorpaySubscription, SubscriptionState } from "@/Types/Models.Types";
import { trackDemoPaid, trackFirstMonthPaid } from "@/services/Tracking/funnelConversions";
import { normalizeBillingInterval } from "@/services/Payments/billingInterval";

/**
 * Webhook handlers for recurring billing.
 *
 * Deliberately NOT part of payments.repository's checkValidAndUpdate, which is
 * uncallable here and wrong for this shape:
 *
 *   - it is keyed on razorpay_order_id, and a mandate authorisation returns no
 *     order id at all;
 *   - it re-reads state via orders.fetch(), and there is no order to fetch;
 *   - its idempotency guard assumes one payment per order, whereas a
 *     subscription has N payments over N months;
 *   - its date arithmetic is additive ("extend from the current expire_date"),
 *     which double-extends when a webhook is replayed;
 *   - it auto-refunds on an authorisation-check failure, which would refund a
 *     legitimate monthly debit and contradicts the non-refundable first period.
 *
 * The one-time path is left untouched. That is the point.
 */

/** Razorpay status -> our state. */
const STATE_FROM_RAZORPAY: Record<string, SubscriptionState> = {
    created: 'created',
    authenticated: 'authenticated',
    active: 'active',
    pending: 'pending',
    halted: 'halted',
    paused: 'paused',
    cancelled: 'cancelled',
    completed: 'completed',
    expired: 'expired'
};

const toDate = (unix?: number | null): Date | null =>
    unix ? new Date(unix * 1000) : null;

const addDays = (date: Date, days: number): Date => {
    const d = new Date(date.getTime());
    d.setDate(d.getDate() + days);
    return d;
};

const addMonths = (date: Date, months: number): Date => {
    const d = new Date(date.getTime());
    d.setMonth(d.getMonth() + months);
    return d;
};

class SubscriptionsRepository {
    /**
     * Finds our row for an incoming event.
     *
     * Primary lookup is the Razorpay subscription id — one indexed read, no API
     * round trip. The notes fallback exists because a `subscription.charged`
     * arriving months later has no local request context, and if our row were
     * ever lost we would otherwise have money we could not attribute.
     */
    findForEvent = async (subscriptionEntity: any) => {
        if (!subscriptionEntity?.id) return null;

        const direct = await RazorpaySubscription.findOne({ razorpay_subscription_id: subscriptionEntity.id });
        if (direct) return direct;

        const localId = subscriptionEntity?.notes?.local_subscription_id;
        if (localId) {
            const byNotes = await RazorpaySubscription.findById(localId).catch(() => null);
            if (byNotes) {
                logger.error(
                    `Subscription ${subscriptionEntity.id} matched only via notes.local_subscription_id — ` +
                    `binding it now (the create-time write must have failed).`
                );
                byNotes.razorpay_subscription_id = subscriptionEntity.id;
                await byNotes.save();
                return byNotes;
            }
        }

        logger.error(`No local row for Razorpay subscription ${subscriptionEntity.id}`);
        return null;
    };

    /** Copies the mirror fields from a Razorpay subscription entity. */
    mirrorEntity = (sub: IRazorpaySubscription, entity: any) => {
        sub.razorpay_status = entity?.status ?? sub.razorpay_status;
        if (entity?.status && STATE_FROM_RAZORPAY[entity.status]) {
            sub.state = STATE_FROM_RAZORPAY[entity.status];
        }
        if (entity?.paid_count !== undefined) sub.paid_count = Number(entity.paid_count) || 0;
        if (entity?.remaining_count !== undefined) sub.remaining_count = Number(entity.remaining_count) || 0;
        if (entity?.auth_attempts !== undefined) sub.auth_attempts = Number(entity.auth_attempts) || 0;
        if (entity?.customer_id) sub.razorpay_customer_id = entity.customer_id;
        if (entity?.payment_method) sub.payment_method = entity.payment_method;

        const charge_at = toDate(entity?.charge_at);
        const current_start = toDate(entity?.current_start);
        const current_end = toDate(entity?.current_end);
        const ended_at = toDate(entity?.ended_at);
        if (charge_at) sub.charge_at = charge_at;
        if (current_start) sub.current_start = current_start;
        if (current_end) sub.current_end = current_end;
        if (ended_at) sub.ended_at = ended_at;
    };

    /**
     * The access-window rule, in one place.
     *
     * ABSOLUTE, never additive: expire_date is a pure function of the cycle end
     * plus a grace buffer. That makes replaying a webhook a no-op and lets the
     * reconciliation job recompute the same answer from a fetched subscription
     * without knowing what happened in between. The existing manual-renewal path
     * extends from the current expire_date, which double-extends on replay —
     * hence not reusing it.
     *
     * The grace matters: UPI debits complete by 9pm IST and Razorpay retries to
     * T+3, so a paying-but-briefly-underfunded customer would otherwise be
     * locked out on the morning of day 8.
     */
    computeExpireDate = (
        sub: IRazorpaySubscription,
        anchor?: Date | null,
        // The audit's whole job is explaining where a date came from, so the
        // caller names the anchor rather than the label being guessed here.
        anchorLabel: string = 'current_end'
    ): { date: Date; from: string } => {
        const grace = env.funnelGraceDays;
        if (anchor) return { date: addDays(anchor, grace), from: anchorLabel };
        if (sub.current_end) return { date: addDays(sub.current_end, grace), from: 'current_end' };
        if (sub.start_at) return { date: addDays(sub.start_at, grace), from: 'start_at' };
        // Last resort: one billing period from now. A weekly mandate must not be
        // handed a month of access it has not paid for.
        return normalizeBillingInterval(sub.billing_interval) === 'weekly'
            ? { date: addDays(addDays(new Date(), 7), grace), from: 'charge_date_plus_week' }
            : { date: addDays(addMonths(new Date(), 1), grace), from: 'charge_date_plus_month' };
    };

    /**
     * Moves access forward to the mandate's current cycle end, never back.
     *
     * Used by reconciliation when it backfills a charge whose webhook was lost:
     * recording the Payment alone leaves the enrollment expiring at the OLD
     * cycle end, and on a weekly plan that locks a paying customer out within
     * days. Idempotent: running it twice changes nothing.
     */
    extendAccessToCycleEnd = async (sub: IRazorpaySubscription): Promise<boolean> => {
        if (!['active', 'authenticated'].includes(String(sub.state)) || !sub.current_end) return false;
        const enrollment = sub.enrollment_id
            ? await Enrollment.findById(sub.enrollment_id)
            : await Enrollment.findOne({ student_id: sub.student_id, course_id: sub.course_id });
        if (!enrollment) return false;

        const { date } = this.computeExpireDate(sub, sub.current_end, 'current_end');
        const current = enrollment.expire_date ? new Date(enrollment.expire_date) : null;
        if (current && current >= date) return false;

        enrollment.expire_date = date;
        enrollment.status = 'active';
        await enrollment.save();
        logger.info(
            `Access for ${sub.razorpay_subscription_id} extended to ${date.toISOString()} ` +
            `(was ${current?.toISOString() ?? 'unset'}) by reconciliation`
        );
        return true;
    };

    private audit = async (row: Record<string, unknown>) => {
        try {
            await MandateDebitAudit.create(row);
        } catch (error: any) {
            // Never let an audit write cost us a payment record.
            logger.error(`Mandate debit audit insert failed: ${error?.message ?? error}`);
        }
    };

    /**
     * Writes a debit into both ledgers.
     *
     * Both, deliberately: the admin report reads the `payments` collection and
     * populates student/enrollment, so writing recurring debits as ordinary
     * Payment rows makes recurring revenue visible with no client changes.
     * `payment_transactions` is genuinely redundant but every existing stat and
     * chart joins on it, and de-duplicating the ledger is a separate refactor
     * that must not ride along with a money feature.
     *
     * Idempotent on razorpay_payment_id, which is the second line of defence
     * after the unique event id: the same payment can legitimately arrive via
     * both `subscription.charged` and `payment.captured`.
     */
    recordDebit = async (
        sub: IRazorpaySubscription,
        paymentEntity: any,
        kind: 'subscription_upfront' | 'subscription_recurring' | 'subscription_retry'
    ) => {
        const paymentId = paymentEntity?.id;
        if (!paymentId) {
            // Malformed: retry rather than record a payment with no id (the
            // Payment model's pre-save guard would reject it anyway).
            throw new Error("subscription.charged carried no payment entity id");
        }

        const existing = await Payment.findOne({ razorpay_payment_id: paymentId }).select("_id");
        if (existing) {
            logger.info(`Debit ${paymentId} already recorded; skipping`);
            return { created: false };
        }

        // PAISE -> RUPEES, at exactly one boundary. Subscription rows are in
        // paise (Razorpay's unit); Payment is in rupees (the admin UI's unit).
        // Getting this wrong is a 100x reporting error.
        const amountRupees = Math.round(Number(paymentEntity.amount ?? 0)) / 100;

        // The transaction model rejects a future payment_date, so clock skew is
        // clamped rather than allowed to throw.
        const entityDate = toDate(paymentEntity?.created_at);
        const paymentDate = entityDate && entityDate <= new Date() ? entityDate : new Date();

        await Payment.create({
            enrollment_id: sub.enrollment_id ?? undefined,
            student_id: sub.student_id,
            amount: amountRupees,
            currency: paymentEntity?.currency ?? "INR",
            payment_method: paymentEntity?.method === 'upi' ? 'upi' : 'razorpay',
            status: 'completed',
            razorpay_payment_id: paymentId,
            razorpay_subscription_id: sub.razorpay_subscription_id,
            razorpay_invoice_id: paymentEntity?.invoice_id ?? undefined,
            payment_kind: kind
        });

        try {
            await PaymentTransaction.create({
                user_id: String(sub.student_id),
                amount: amountRupees,
                currency: paymentEntity?.currency ?? "INR",
                status: 'completed',
                payment_method: paymentEntity?.method === 'upi' ? 'upi' : 'razorpay',
                transaction_id: paymentId,
                razorpay_subscription_id: sub.razorpay_subscription_id,
                payment_kind: kind,
                payment_date: paymentDate
            });
        } catch (error: any) {
            // transaction_id is unique, which makes this ledger idempotent on its
            // own. A duplicate here means a previous attempt wrote the
            // transaction but died before (or after) the Payment row — so
            // swallow it rather than throwing, which would otherwise turn a
            // partially-applied debit into an event that can never succeed.
            if (error?.code !== 11000) throw error;
            logger.info(`Transaction ledger already had ${paymentId}; continuing`);
        }

        // The first-month conversion, checked here rather than in handleCharged
        // so a debit backfilled by reconciliation counts too.
        if (kind !== 'subscription_upfront') void trackFirstMonthPaid(sub._id as any);

        return { created: true, amountRupees };
    };

    /**
     * subscription.authenticated — the mandate is live and the first period is
     * paid. This is where access begins, so it is the most important handler.
     */
    handleAuthenticated = async (sub: IRazorpaySubscription, payload: any, eventId: string) => {
        const entity = payload?.payload?.subscription?.entity;
        const paymentEntity = payload?.payload?.payment?.entity;

        this.mirrorEntity(sub, entity);
        sub.state = 'authenticated';
        sub.authenticated_at = sub.authenticated_at ?? new Date();
        sub.consecutive_failures = 0;
        if (paymentEntity?.token_id) sub.razorpay_token_id = paymentEntity.token_id;
        if (paymentEntity?.vpa) sub.upi_vpa_masked = String(paymentEntity.vpa).replace(/^(.{2}).*(@.*)$/, "$1***$2");

        // Access runs to the first debit date plus grace, so nobody is locked
        // out while the day-8 charge is still settling.
        const { date: expireDate, from } = this.computeExpireDate(sub, sub.start_at, 'start_at');

        const prior = await Enrollment.findOne({
            student_id: sub.student_id,
            course_id: sub.course_id
        }).select('expire_date').lean();

        const oldExpire = prior?.expire_date ?? null;

        /**
         * Settle WHICH enrollment row this mandate owns.
         *
         * Three callers reach this concurrently for the same mandate — the
         * webhook, the status poll and the reconciliation cron — and
         * {student_id, course_id} is deliberately non-unique, so it cannot
         * serialize them: an upsert on a non-unique key lets two racing callers
         * both insert. The lock is therefore the PARTIAL UNIQUE index on
         * razorpay_subscription_id (see the Enrollment model): one mandate, one
         * enrollment, enforced by the database rather than by timing.
         *
         * State is applied below through .save() rather than in the write here,
         * because the post('save') hook is what puts the student into the
         * course's permanent classes and findOneAndUpdate would not fire it.
         */
        const findOwn = () => Enrollment.findOne({ razorpay_subscription_id: sub.razorpay_subscription_id });

        let enrollment =
            // A row this mandate already owns (replay, retry, self-heal).
            (await findOwn()) ??
            // Otherwise adopt a pre-existing enrollment for the same course —
            // concurrent callers converge on the same _id, so this is safe.
            (await Enrollment.findOne({ student_id: sub.student_id, course_id: sub.course_id }));

        if (!enrollment) {
            try {
                enrollment = await Enrollment.create({
                    student_id: sub.student_id,
                    course_id: sub.course_id,
                    razorpay_subscription_id: sub.razorpay_subscription_id
                });
            } catch (error: any) {
                // Lost the insert race: the unique index rejected the second
                // write, so the winner's row is the one to use.
                if (error?.code !== 11000) throw error;
                enrollment = await findOwn();
                if (!enrollment) throw error;
            }
        }

        enrollment.status = 'active';
        enrollment.payment_status = 'paid';
        enrollment.expire_date = expireDate;
        (enrollment as any).razorpay_subscription_id = sub.razorpay_subscription_id;
        (enrollment as any).billing_mode = 'recurring';
        // A paid first week is NOT a free trial: leaving is_trial set would
        // make the trial automations treat a paying customer as a trialist.
        (enrollment as any).is_trial = false;
        await enrollment.save();

        sub.enrollment_id = enrollment._id as any;
        await sub.save();

        let recorded: { created: boolean } = { created: false };
        if (paymentEntity?.id) {
            recorded = await this.recordDebit(sub, paymentEntity, 'subscription_upfront');
        }

        await this.audit({
            subscription_id: sub._id,
            razorpay_subscription_id: sub.razorpay_subscription_id,
            enrollment_id: enrollment._id,
            student_id: sub.student_id,
            course_id: sub.course_id,
            razorpay_payment_id: paymentEntity?.id ?? null,
            cycle_number: 0,
            amount_paise: paymentEntity?.amount ?? sub.upfront_amount_paise,
            kind: 'upfront',
            old_expire_date: oldExpire,
            new_expire_date: expireDate,
            computed_from: from,
            outcome: recorded.created ? 'extended' : 'duplicate_ignored',
            webhook_event_id: eventId
        });

        // Non-blocking, mirroring the one-time path: a scheduling failure must
        // not fail a webhook we have already taken money for.
        void (async () => {
            try {
                const mod = await import("@/services/Enrollment/monthlyScheduleAutomation.service");
                const fn = (mod as any).scheduleMonthlyMaterials;
                if (typeof fn === 'function') {
                    await fn(String(sub.course_id), String(sub.student_id), new Date());
                }
            } catch (error: any) {
                logger.error(`scheduleMonthlyMaterials failed after authentication: ${error?.message ?? error}`);
            }
        })();

        await this.joinPickedBatch(sub);

        // The ₹99 conversion for Meta. Reached from the webhook, the status
        // poll and reconciliation alike; it claims its own stamp, so it is
        // reported once whichever gets here first.
        void trackDemoPaid(sub._id as any);

        // A WhatsApp-funnel buyer is told in the chat and asked for her address.
        // A no-op for website purchases; claims its own step, so it runs once.
        // Imported lazily: the WhatsApp funnel itself depends on this module.
        void import("@/services/WhatsappFunnel/whatsappFunnel.service")
            .then((mod) => mod.notifyWhatsappFunnelPaid(String(sub._id)))
            .catch((error: any) => logger.error(`WhatsApp funnel paid notice failed: ${error?.message ?? error}`));

        logger.info(`Mandate authenticated: sub=${sub.razorpay_subscription_id} enrollment=${enrollment._id}`);
        return { enrollmentId: String(enrollment._id) };
    };

    /**
     * subscription.charged — a monthly debit landed. This is the handler that
     * records recurring revenue and pushes access forward.
     */
    handleCharged = async (sub: IRazorpaySubscription, payload: any, eventId: string) => {
        const entity = payload?.payload?.subscription?.entity;
        const paymentEntity = payload?.payload?.payment?.entity;

        this.mirrorEntity(sub, entity);
        sub.state = 'active';
        sub.last_charge_at = new Date();
        sub.consecutive_failures = 0;
        // A successful cycle clears the reminder dedupe so the next cycle's
        // (next week's or next month's) courtesy message can fire.
        sub.predebit_reminders_sent = [];

        const cycleEnd = toDate(entity?.current_end) ?? sub.current_end ?? null;
        const { date: expireDate, from } = this.computeExpireDate(sub, cycleEnd);

        const enrollment = sub.enrollment_id
            ? await Enrollment.findById(sub.enrollment_id)
            : await Enrollment.findOne({ student_id: sub.student_id, course_id: sub.course_id });

        const oldExpire = enrollment?.expire_date ?? null;

        if (enrollment) {
            enrollment.status = 'active';
            enrollment.payment_status = 'paid';
            enrollment.expire_date = expireDate;
            (enrollment as any).billing_mode = 'recurring';
            await enrollment.save();
            sub.enrollment_id = enrollment._id as any;
        } else {
            logger.error(
                `subscription.charged for ${sub.razorpay_subscription_id} has no enrollment — ` +
                `reconciliation will self-heal it.`
            );
        }

        await sub.save();

        const recorded = await this.recordDebit(sub, paymentEntity, 'subscription_recurring');

        await this.audit({
            subscription_id: sub._id,
            razorpay_subscription_id: sub.razorpay_subscription_id,
            enrollment_id: enrollment?._id ?? null,
            student_id: sub.student_id,
            course_id: sub.course_id,
            razorpay_payment_id: paymentEntity?.id ?? null,
            razorpay_invoice_id: paymentEntity?.invoice_id ?? null,
            cycle_number: sub.paid_count,
            amount_paise: paymentEntity?.amount ?? sub.recurring_amount_paise,
            kind: 'recurring',
            old_expire_date: oldExpire,
            new_expire_date: expireDate,
            computed_from: from,
            outcome: !enrollment ? 'enrollment_missing' : recorded.created ? 'extended' : 'duplicate_ignored',
            webhook_event_id: eventId
        });

        logger.info(`Recurring debit recorded: sub=${sub.razorpay_subscription_id} cycle=${sub.paid_count}`);
    };

    /**
     * subscription.pending — a debit failed and Razorpay is retrying.
     *
     * Access is deliberately NOT revoked: the grace window covers the whole
     * T+0..T+3 ladder, so a customer whose account was briefly short is never
     * locked out mid-retry.
     */
    handlePending = async (sub: IRazorpaySubscription, payload: any, eventId: string) => {
        const entity = payload?.payload?.subscription?.entity;
        const paymentEntity = payload?.payload?.payment?.entity;

        this.mirrorEntity(sub, entity);
        sub.state = 'pending';
        sub.consecutive_failures = (sub.consecutive_failures ?? 0) + 1;
        sub.last_failure_at = new Date();
        if (paymentEntity?.error_code) sub.last_failure_code = paymentEntity.error_code;
        if (paymentEntity?.error_description) sub.last_failure_description = paymentEntity.error_description;
        await sub.save();

        await this.audit({
            subscription_id: sub._id,
            razorpay_subscription_id: sub.razorpay_subscription_id,
            enrollment_id: sub.enrollment_id,
            student_id: sub.student_id,
            course_id: sub.course_id,
            kind: 'retry',
            amount_paise: sub.recurring_amount_paise,
            outcome: 'charge_failed',
            computed_from: 'none',
            webhook_event_id: eventId,
            notes: sub.last_failure_description ?? null
        });

        logger.error(
            `Mandate debit failed (attempt ${sub.consecutive_failures}) for ${sub.razorpay_subscription_id}: ` +
            `${sub.last_failure_description ?? 'no reason given'}`
        );
    };

    /**
     * subscription.halted — the retry ladder is exhausted.
     *
     * Treated as "probably revoked in the UPI app", because revoking there does
     * not reliably reach us as a cancellation event; the debit simply starts
     * failing. Access still runs out through the existing expiration automation
     * rather than being cut here, so there is only ever one revocation path.
     */
    handleHalted = async (sub: IRazorpaySubscription, payload: any) => {
        this.mirrorEntity(sub, payload?.payload?.subscription?.entity);
        sub.state = 'halted';
        sub.cancel_reason = sub.cancel_reason ?? 'inferred_halted';
        // A halt is the closest thing we get to "she revoked the mandate in her
        // UPI app", and it never sets cancelled_at — so without this the
        // win-back sequence would have no clock to run off and stay silent.
        sub.cancel_requested_at = sub.cancel_requested_at ?? new Date();
        await sub.save();
        logger.error(`Mandate halted for ${sub.razorpay_subscription_id} — likely revoked in the UPI app`);
    };

    handleCancelled = async (sub: IRazorpaySubscription, payload: any) => {
        this.mirrorEntity(sub, payload?.payload?.subscription?.entity);
        sub.state = 'cancelled';
        sub.cancelled_at = sub.cancelled_at ?? new Date();
        // ?? so an end-of-cycle cancellation keeps the moment she actually
        // asked, days earlier, rather than being back-dated to the lapse.
        sub.cancel_requested_at = sub.cancel_requested_at ?? sub.cancelled_at;
        // Preserve a locally-set reason (student or admin initiated) rather than
        // overwriting it with the generic provider one.
        sub.cancel_reason = sub.cancel_reason ?? 'razorpay';
        await sub.save();
        // expire_date untouched: the copy promises she keeps the paid cycle.
        logger.info(`Mandate cancelled for ${sub.razorpay_subscription_id} (${sub.cancel_reason})`);
    };

    handleActivated = async (sub: IRazorpaySubscription, payload: any) => {
        this.mirrorEntity(sub, payload?.payload?.subscription?.entity);
        sub.state = 'active';
        sub.consecutive_failures = 0;
        sub.predebit_reminders_sent = [];
        await sub.save();

        // Recovered from a failed run: put access back if the expiry automation
        // had already deactivated the enrollment.
        if (sub.enrollment_id) {
            const enrollment = await Enrollment.findById(sub.enrollment_id);
            if (enrollment && enrollment.status === 'inactive') {
                enrollment.status = 'active';
                await enrollment.save();
            }
        }
    };

    handleCompleted = async (sub: IRazorpaySubscription, payload: any) => {
        this.mirrorEntity(sub, payload?.payload?.subscription?.entity);
        sub.state = 'completed';
        await sub.save();
        // total_count exhausted, which is "the mandate ran its course", not
        // "the customer left". At 120 months this should never fire in practice,
        // but a shorter-count experiment must not silently strand anyone.
        logger.info(`Mandate completed (count exhausted) for ${sub.razorpay_subscription_id}`);
    };

    handleGenericMirror = async (sub: IRazorpaySubscription, payload: any) => {
        this.mirrorEntity(sub, payload?.payload?.subscription?.entity);
        await sub.save();
    };

    /**
     * Joins the batch the visitor picked, server-side.
     *
     * Server-side because the browser may never come back from the UPI app: the
     * money is taken and the enrollment exists, so batch membership must not
     * depend on the client surviving the hand-off. `$addToSet` makes it
     * idempotent and safe to re-run from reconciliation.
     */
    joinPickedBatch = async (sub: IRazorpaySubscription) => {
        if (!sub.batch_id || sub.batch_joined) return;
        try {
            const Batch = (await import("@/models/Courses/batches.model")).default;
            const result = await Batch.updateOne({ _id: sub.batch_id }, { $addToSet: { students: sub.student_id } });

            // Matching nothing means the batch was deleted after the funnel
            // snapshot froze its id. Flagging joined anyway would leave someone
            // who has paid in no batch at all, silently and permanently, since
            // reconciliation skips rows already marked joined. Leave the flag
            // off so it stays visible as unjoined, and say so loudly.
            if (result.matchedCount === 0) {
                logger.error(
                    `Batch join failed for subscription ${sub._id}: batch ${sub.batch_id} no longer exists. ` +
                    `Student ${sub.student_id} has paid but is in NO batch — assign one manually and re-generate ` +
                    `the funnel so it stops offering a deleted slot.`
                );
                return;
            }

            await RazorpaySubscription.updateOne({ _id: sub._id }, { $set: { batch_joined: true } });
            logger.info(`Student ${sub.student_id} added to batch ${sub.batch_id}`);
        } catch (error: any) {
            // Recoverable and retried by reconciliation; never fail the webhook
            // for it, since the payment itself is already recorded.
            logger.error(`Batch join failed for subscription ${sub._id}: ${error?.message ?? error}`);
        }
    };

    /** Admin list, filtered to the states that need human attention by default. */
    listForAdmin = async (filters: { state?: string; course_id?: string; channel?: string }) => {
        const query: Record<string, unknown> = {};
        // 'all' = every state; no state = the two that need a human.
        if (filters.state === 'all') { /* no state filter */ }
        else if (filters.state) query.state = filters.state;
        else query.state = { $in: ['pending', 'halted'] };
        if (filters.course_id) query.course_id = filters.course_id;
        // Rows from before the field existed are website purchases.
        if (filters.channel === 'whatsapp') query.channel = 'whatsapp';
        else if (filters.channel === 'website') query.channel = { $ne: 'whatsapp' };

        const subs = await RazorpaySubscription.find(query)
            .populate({ path: "student_id", select: "_id first_name last_name phone email" })
            .populate({ path: "course_id", select: "_id title" })
            .sort({ updatedAt: -1 })
            .limit(200)
            .lean();

        return new serviceResponse(true, 200, "ok", { subscriptions: subs });
    };
}

export default SubscriptionsRepository;
