import 'dotenv/config';
import cron from 'node-cron';
import logger from '@/utils/logger';
import { drainPendingWebhookEvents } from '@/services/Payments/webhookProcessor.service';

/**
 * Drains Razorpay webhook events the inline attempt could not process.
 *
 * The webhook endpoint persists an event, ACKs, then tries to process it in the
 * API process for latency. When that attempt fails — a transient Mongo blip, a
 * bug, a downstream timeout — the row is left `failed` with a backoff, and this
 * job picks it up. Without it a single failed delivery would silently lose a
 * recurring debit that Razorpay considers delivered.
 */
export class WebhookEventRetryAutomationService {
    private static instance: WebhookEventRetryAutomationService;
    private isRunning = false;
    private cronTask: ReturnType<typeof cron.schedule> | null = null;

    private constructor() {}

    public static getInstance(): WebhookEventRetryAutomationService {
        if (!WebhookEventRetryAutomationService.instance) {
            WebhookEventRetryAutomationService.instance = new WebhookEventRetryAutomationService();
        }
        return WebhookEventRetryAutomationService.instance;
    }

    public startAutomation(): void {
        if (this.isRunning) {
            logger.warn('Webhook event retry service is already running');
            return;
        }

        // Every 2 minutes: money-bearing events should not wait long, and the
        // query is a single indexed lookup that finds nothing on a healthy day.
        this.cronTask = cron.schedule('*/2 * * * *', async () => {
            try {
                const drained = await drainPendingWebhookEvents(25);
                if (drained > 0) logger.info(`Webhook retry: processed ${drained} pending event(s)`);
            } catch (error: any) {
                logger.error(`Webhook retry sweep failed: ${error?.message ?? error}`);
            }
        }, { timezone: 'Asia/Kolkata' });

        this.isRunning = true;
        logger.info('Webhook event retry enabled - drains pending Razorpay events every 2 minutes');
    }

    public stopAutomation(): void {
        if (!this.isRunning) return;
        this.cronTask?.stop();
        this.cronTask = null;
        this.isRunning = false;
        logger.info('Webhook event retry service stopped');
    }
}
