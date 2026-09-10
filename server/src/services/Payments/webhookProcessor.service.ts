import RazorpayWebhookEvent from "@/models/Payments/razorpay_webhook_event.model";
import Payment from "@/models/Payments/payments.model";
import logger from "@/utils/logger";
import SubscriptionsRepository from "@/repository/Payments/subscriptions.repository";

/**
 * Processes persisted Razorpay webhook events.
 *
 * Separated from the HTTP handler so the same code runs from two places: inline
 * right after the ACK (the 'paying' screen is polling, so latency matters) and
 * from the retry cron (so nothing is lost when the inline attempt fails). Both
 * are safe because a compare-and-set claims the event first.
 */

const MAX_ATTEMPTS = 8;

/** Subscription events we act on. Anything else is mirrored or ignored. */
const HANDLED = new Set([
    'subscription.authenticated',
    'subscription.activated',
    'subscription.charged',
    'subscription.pending',
    'subscription.halted',
    'subscription.cancelled',
    'subscription.completed',
    'subscription.paused',
    'subscription.resumed',
    'subscription.updated',
    'payment.failed',
    'refund.processed'
]);

const repository = new SubscriptionsRepository();

/** Exponential backoff, capped so a stuck event retries hourly, not never. */
const nextAttemptDelayMs = (attempts: number): number =>
    Math.min(2 ** attempts, 60) * 60 * 1000;

export async function processWebhookEvent(eventRowId: string): Promise<void> {
    // Claim it. The inline call and the cron can both reach the same row, and
    // this is what stops them applying it twice.
    const claimed = await RazorpayWebhookEvent.findOneAndUpdate(
        { _id: eventRowId, status: { $in: ['received', 'failed'] } },
        { $set: { status: 'processing' }, $inc: { attempts: 1 } },
        { new: true }
    );
    if (!claimed) return;

    try {
        const payload = JSON.parse(claimed.raw_body);
        const event: string = payload?.event ?? '';

        if (!HANDLED.has(event)) {
            await RazorpayWebhookEvent.updateOne({ _id: claimed._id }, {
                $set: { status: 'ignored', processed_at: new Date() }
            });
            logger.info(`Razorpay webhook ignored: ${event}`);
            return;
        }

        await dispatch(event, payload, claimed.event_id);

        await RazorpayWebhookEvent.updateOne({ _id: claimed._id }, {
            $set: { status: 'processed', processed_at: new Date(), last_error: null }
        });
    } catch (error: any) {
        const attempts = claimed.attempts ?? 1;
        const dead = attempts >= MAX_ATTEMPTS;

        await RazorpayWebhookEvent.updateOne({ _id: claimed._id }, {
            $set: {
                status: dead ? 'dead' : 'failed',
                last_error: String(error?.message ?? error).slice(0, 900),
                next_attempt_at: dead ? null : new Date(Date.now() + nextAttemptDelayMs(attempts))
            }
        });

        if (dead) {
            // Terminal. Money may be involved, so this has to be loud enough to
            // be noticed rather than buried in an info log.
            logger.error(
                `DEAD WEBHOOK EVENT ${claimed.event_id} (${claimed.event}) after ${attempts} attempts — ` +
                `MANUAL INTERVENTION REQUIRED: ${error?.message ?? error}`
            );
        } else {
            logger.error(`Webhook ${claimed.event_id} failed (attempt ${attempts}): ${error?.message ?? error}`);
        }
    }
}

async function dispatch(event: string, payload: any, eventId: string): Promise<void> {
    // Refunds and generic payment failures are not subscription-scoped.
    if (event === 'refund.processed') {
        const paymentId = payload?.payload?.payment?.entity?.id
            ?? payload?.payload?.refund?.entity?.payment_id;
        if (!paymentId) return;
        const payment = await Payment.findOne({ razorpay_payment_id: paymentId });
        if (!payment) return;
        // Deliberately does NOT shorten expire_date: an admin refunding as
        // goodwill should not also revoke access. Flagged for a human instead.
        await payment.markRefunded();
        logger.error(`Refund processed for payment ${paymentId} — review access manually if needed`);
        return;
    }

    const subscriptionEntity = payload?.payload?.subscription?.entity;

    if (event === 'payment.failed') {
        // Only interesting here when it belongs to a mandate; otherwise the
        // one-time path owns it.
        const paymentEntity = payload?.payload?.payment?.entity;
        const subId = subscriptionEntity?.id ?? paymentEntity?.subscription_id;
        if (!subId) return;
        const sub = await repository.findForEvent({ id: subId, notes: paymentEntity?.notes });
        if (!sub) return;
        await repository.handlePending(sub, payload, eventId);
        return;
    }

    if (!subscriptionEntity?.id) {
        logger.error(`Subscription event ${event} arrived without a subscription entity`);
        return;
    }

    const sub = await repository.findForEvent(subscriptionEntity);
    if (!sub) {
        // Throwing would retry forever against a row that does not exist, so
        // this is recorded and dropped; reconciliation reports the orphan.
        logger.error(`Dropping ${event} for unknown subscription ${subscriptionEntity.id}`);
        return;
    }

    switch (event) {
        case 'subscription.authenticated':
            await repository.handleAuthenticated(sub, payload, eventId);
            break;
        case 'subscription.charged':
            await repository.handleCharged(sub, payload, eventId);
            break;
        case 'subscription.activated':
        case 'subscription.resumed':
            await repository.handleActivated(sub, payload);
            break;
        case 'subscription.pending':
            await repository.handlePending(sub, payload, eventId);
            break;
        case 'subscription.halted':
            await repository.handleHalted(sub, payload);
            break;
        case 'subscription.cancelled':
            await repository.handleCancelled(sub, payload);
            break;
        case 'subscription.completed':
            await repository.handleCompleted(sub, payload);
            break;
        case 'subscription.paused':
            sub.state = 'paused';
            await repository.handleGenericMirror(sub, payload);
            break;
        case 'subscription.updated':
        default:
            // Cheap insurance against drift.
            await repository.handleGenericMirror(sub, payload);
            break;
    }
}

/** Drains events the inline attempt could not process. Called by the cron. */
export async function drainPendingWebhookEvents(limit = 25): Promise<number> {
    const due = await RazorpayWebhookEvent.find({
        status: { $in: ['received', 'failed'] },
        $or: [{ next_attempt_at: null }, { next_attempt_at: { $lte: new Date() } }]
    })
        .select("_id")
        .sort({ createdAt: 1 })
        .limit(limit)
        .lean();

    for (const row of due) {
        await processWebhookEvent(String(row._id));
    }
    return due.length;
}
