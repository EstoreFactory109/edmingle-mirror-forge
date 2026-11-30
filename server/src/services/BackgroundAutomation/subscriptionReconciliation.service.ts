import 'dotenv/config';
import cron from 'node-cron';
import Razorpay from 'razorpay';
import logger from '@/utils/logger';
import { razorpayConfig } from '@/config/configurations';
import RazorpaySubscription from '@/models/Payments/subscription.model';
import Payment from '@/models/Payments/payments.model';
import SubscriptionsRepository from '@/repository/Payments/subscriptions.repository';

/**
 * Hourly drift poller for UPI Autopay mandates.
 *
 * This is the safety net that turns "we depend on webhooks" into "we prefer
 * webhooks". Razorpay is authoritative about a mandate's state and how many
 * times it has been charged, so this job asks it directly and repairs anything
 * our webhook handling missed — a delivery lost while the endpoint was
 * misconfigured, a subscription created but never bound to a local row, an
 * enrollment that failed to write after the money was taken.
 *
 * The `paid_count` comparison is the important one: it is what guarantees money
 * is never silently unrecorded, even if webhooks were down for a day.
 */
export class SubscriptionReconciliationAutomationService {
    private static instance: SubscriptionReconciliationAutomationService;
    private isRunning = false;
    private cronTask: ReturnType<typeof cron.schedule> | null = null;
    private razorpay = new Razorpay(razorpayConfig);
    private repository = new SubscriptionsRepository();

    private constructor() {}

    public static getInstance(): SubscriptionReconciliationAutomationService {
        if (!SubscriptionReconciliationAutomationService.instance) {
            SubscriptionReconciliationAutomationService.instance = new SubscriptionReconciliationAutomationService();
        }
        return SubscriptionReconciliationAutomationService.instance;
    }

    public startAutomation(): void {
        if (this.isRunning) {
            logger.warn('Subscription reconciliation service is already running');
            return;
        }

        // Offset from the top of the hour so it does not pile onto every other
        // hourly job.
        this.cronTask = cron.schedule('15 * * * *', async () => {
            try {
                await this.reconcile();
            } catch (error: any) {
                logger.error(`Subscription reconciliation sweep failed: ${error?.message ?? error}`);
            }
        }, { timezone: 'Asia/Kolkata' });

        this.isRunning = true;
        logger.info('Subscription reconciliation enabled - polls Razorpay hourly for mandate drift');
    }

    public stopAutomation(): void {
        if (!this.isRunning) return;
        this.cronTask?.stop();
        this.cronTask = null;
        this.isRunning = false;
        logger.info('Subscription reconciliation service stopped');
    }

    /** Rows worth checking. Index-backed and cheap on a healthy day. */
    private candidates = async () => {
        const sixHoursAgo = new Date(Date.now() - 6 * 60 * 60 * 1000);
        const now = new Date();

        return RazorpaySubscription.find({
            $or: [
                // (a) live mandates not synced recently
                {
                    state: { $in: ['created', 'authenticated', 'active', 'pending'] },
                    $or: [{ last_synced_at: null }, { last_synced_at: { $lt: sixHoursAgo } }]
                },
                // (b) an authorisation window that has passed — almost certainly expired
                { state: 'created', expire_by: { $lt: now } },
                // (c) a debit that should have landed by now
                { charge_at: { $lt: sixHoursAgo }, state: { $ne: 'pending' } },
                // (d) paid but with no enrollment: the worst failure mode, since
                //     the customer has been charged and has no access
                { state: { $in: ['authenticated', 'active'] }, enrollment_id: null },
                // (e) a row whose Razorpay id was never bound (create-time crash)
                { razorpay_subscription_id: /^pending_/ }
            ]
        }).limit(200);
    };

    public reconcile = async (): Promise<void> => {
        const rows = await this.candidates();
        if (rows.length === 0) return;

        logger.info(`Reconciling ${rows.length} subscription(s)`);
        let repaired = 0;

        for (const sub of rows) {
            try {
                // Never bound to Razorpay. Nothing to fetch; if the authorisation
                // window has passed it can only be dead.
                if (sub.razorpay_subscription_id.startsWith('pending_')) {
                    if (sub.expire_by && sub.expire_by < new Date()) {
                        sub.state = 'expired';
                        sub.last_synced_at = new Date();
                        await sub.save();
                        logger.error(`Unbound subscription ${sub._id} expired without ever reaching Razorpay`);
                    }
                    continue;
                }

                const remote: any = await this.razorpay.subscriptions.fetch(sub.razorpay_subscription_id);

                if (remote?.status && remote.status !== sub.razorpay_status) {
                    // Our view disagreed with Razorpay's — record that it happened
                    // so a pattern of missed webhooks is visible rather than
                    // silently self-healing forever.
                    sub.drift_detected_at = new Date();
                    logger.error(
                        `Mandate drift on ${sub.razorpay_subscription_id}: local '${sub.razorpay_status}' ` +
                        `vs Razorpay '${remote.status}'`
                    );
                    repaired++;
                }

                this.repository.mirrorEntity(sub, remote);
                sub.last_synced_at = new Date();
                await sub.save();

                // Self-heal the money-taken-but-no-access case by re-running the
                // authentication handler from the fetched entity.
                if (['authenticated', 'active'].includes(sub.state) && !sub.enrollment_id) {
                    logger.error(
                        `Subscription ${sub.razorpay_subscription_id} is ${sub.state} with no enrollment — repairing`
                    );
                    await this.repository.handleAuthenticated(
                        sub,
                        { payload: { subscription: { entity: remote } } },
                        `reconciliation:${Date.now()}`
                    );
                    repaired++;
                }

                // Money we never recorded. paid_count is authoritative at
                // Razorpay, so a shortfall means at least one charge webhook was
                // lost. Backfill from the invoice list rather than guessing.
                const localCount = await Payment.countDocuments({
                    razorpay_subscription_id: sub.razorpay_subscription_id,
                    payment_kind: { $in: ['subscription_recurring', 'subscription_upfront'] },
                    status: 'completed'
                });
                const remotePaid = Number(remote?.paid_count ?? 0);
                if (remotePaid > localCount) {
                    logger.error(
                        `Unrecorded debits for ${sub.razorpay_subscription_id}: Razorpay says ${remotePaid}, ` +
                        `we have ${localCount}. Backfilling.`
                    );
                    await this.backfillMissingPayments(sub, remotePaid - localCount);
                    repaired++;
                }

                // A lost charge webhook also means access was never moved to
                // the new cycle end. Recording the Payment does not fix that, and
                // on a weekly plan it would lock a paying customer out within
                // days. Forward-only, so a healthy mandate is left alone.
                if (await this.repository.extendAccessToCycleEnd(sub)) repaired++;

                // Batch membership is idempotent, so retrying a failed join costs
                // nothing.
                if (sub.batch_id && !sub.batch_joined && sub.enrollment_id) {
                    await this.repository.joinPickedBatch(sub);
                }

                // Razorpay rate limits, so pace the sweep.
                await new Promise((r) => setTimeout(r, 200));
            } catch (error: any) {
                logger.error(
                    `Reconciliation failed for subscription ${sub.razorpay_subscription_id}: ${error?.message ?? error}`
                );
            }
        }

        if (repaired > 0) logger.error(`Reconciliation repaired ${repaired} subscription issue(s)`);
    };

    /**
     * Recovers debits whose webhooks never arrived, by reading the mandate's own
     * payment history from Razorpay.
     */
    private backfillMissingPayments = async (sub: any, _missing: number) => {
        try {
            // Paged: a weekly mandate passes 100 invoices in about two years.
            const items: any[] = [];
            for (let skip = 0; skip < 2000; skip += 100) {
                const page: any = await (this.razorpay as any).invoices.all({
                    subscription_id: sub.razorpay_subscription_id,
                    count: 100,
                    skip
                });
                const pageItems = page?.items ?? [];
                items.push(...pageItems);
                if (pageItems.length < 100) break;
            }

            for (const invoice of items) {
                if (!invoice?.payment_id || invoice.status !== 'paid') continue;

                const already = await Payment.findOne({ razorpay_payment_id: invoice.payment_id }).select('_id');
                if (already) continue;

                await this.repository.recordDebit(
                    sub,
                    {
                        id: invoice.payment_id,
                        amount: invoice.amount,
                        currency: invoice.currency ?? 'INR',
                        invoice_id: invoice.id,
                        created_at: invoice.paid_at ?? invoice.created_at
                    },
                    'subscription_recurring'
                );
                logger.info(`Backfilled debit ${invoice.payment_id} for ${sub.razorpay_subscription_id}`);
            }
        } catch (error: any) {
            logger.error(`Backfill failed for ${sub.razorpay_subscription_id}: ${error?.message ?? error}`);
        }
    };
}
