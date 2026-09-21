import 'dotenv/config';
import cron from 'node-cron';
import GmailConnection from '@/models/Gmail/gmailConnection.model';
import { GmailReauthRequiredError, getAccessToken, startWatch } from '@/services/Gmail/gmailClient';
import logger from '@/utils/logger';

/**
 * Keeps the Gmail push watch alive.
 *
 * Gmail's watch lapses after 7 days, and when it does this integration fails in
 * the worst possible way: no error, no bounce, no alert — enquiries simply stop
 * being answered, and nobody notices until someone asks why a lead went cold.
 * Google's own guidance is to re-call watch at least daily.
 *
 * Runs every day at 03:00 IST, and renews anything expiring within 48 hours, so
 * a single failed night is not enough to lose the watch.
 */
export class GmailWatchRenewalService {
    private static instance: GmailWatchRenewalService;
    private isRunning = false;
    private cronTask: ReturnType<typeof cron.schedule> | null = null;

    private constructor() {}

    public static getInstance(): GmailWatchRenewalService {
        if (!GmailWatchRenewalService.instance) {
            GmailWatchRenewalService.instance = new GmailWatchRenewalService();
        }
        return GmailWatchRenewalService.instance;
    }

    public startAutomation(): void {
        if (this.isRunning) {
            logger.warn('Gmail watch renewal service is already running');
            return;
        }
        this.cronTask = cron.schedule('0 3 * * *', async () => {
            await this.renewDue();
        }, { timezone: 'Asia/Kolkata' });

        this.isRunning = true;
        logger.info('Gmail watch renewal enabled - daily 03:00 IST, renewing anything within 48h of expiry');
    }

    public stopAutomation(): void {
        if (!this.isRunning) return;
        this.cronTask?.stop();
        this.cronTask = null;
        this.isRunning = false;
        logger.info('Gmail watch renewal service stopped');
    }

    /** Public so it can be run by hand from the diagnostic. */
    public async renewDue(): Promise<number> {
        try {
            const cutoff = new Date(Date.now() + 48 * 60 * 60 * 1000);
            const due: any[] = await GmailConnection.find({
                is_active: true,
                $or: [{ watch_expires_at: null }, { watch_expires_at: { $lte: cutoff } }]
            });

            let renewed = 0;
            for (const connection of due) {
                try {
                    const accessToken = await getAccessToken(connection.refresh_token);
                    const { historyId, expiration } = await startWatch(accessToken);

                    await GmailConnection.updateOne({ _id: connection._id }, {
                        $set: {
                            watch_expires_at: expiration,
                            last_watch_renewed_at: new Date(),
                            last_error: null,
                            // Only set when absent: overwriting a live cursor
                            // here would skip every message that arrived since
                            // the last pass.
                            ...(connection.last_history_id ? {} : { last_history_id: historyId })
                        }
                    });
                    renewed++;
                    logger.info(`Gmail watch renewed for ${connection.email} until ${expiration.toISOString()}`);
                } catch (error: any) {
                    const message = String(error?.message ?? error);
                    const reauth = error instanceof GmailReauthRequiredError;
                    await GmailConnection.updateOne({ _id: connection._id }, {
                        $set: { last_error: `watch renewal failed: ${message}`, ...(reauth ? { needs_reconnect: true } : {}) }
                    });
                    logger.error(
                        `Gmail watch renewal FAILED for ${connection.email}: ${message}` +
                        (reauth ? ' — RECONNECT REQUIRED, this will not self-heal' : '')
                    );
                }
            }
            return renewed;
        } catch (error: any) {
            logger.error(`Gmail watch renewal run failed: ${error?.message ?? error}`);
            return 0;
        }
    }
}

export default GmailWatchRenewalService;
