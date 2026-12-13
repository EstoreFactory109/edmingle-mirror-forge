import 'dotenv/config';
import cron from 'node-cron';
import WhatsappLog from '@/models/AuditLog/whatsappLog.model';
import logger from '@/utils/logger';

/** How long a WhatsApp log row is kept. */
export const WHATSAPP_LOG_RETENTION_DAYS = 30;

/**
 * Keeps the WhatsApp audit log to the last 30 days: every night at 3:00 AM IST
 * it deletes rows older than that. (It used to wipe everything every Sunday,
 * which made "did she get her class link last Friday?" unanswerable by Monday.)
 */
export class WhatsappLogCleanupService {
    private static instance: WhatsappLogCleanupService;
    private isRunning = false;
    private cronTask: ReturnType<typeof cron.schedule> | null = null;

    private constructor() {}

    public static getInstance(): WhatsappLogCleanupService {
        if (!WhatsappLogCleanupService.instance) {
            WhatsappLogCleanupService.instance = new WhatsappLogCleanupService();
        }
        return WhatsappLogCleanupService.instance;
    }

    public startAutomation(): void {
        if (this.isRunning) {
            logger.warn('WhatsApp log cleanup service is already running');
            return;
        }

        // 3:00 AM IST every day, outside every class and reminder window.
        this.cronTask = cron.schedule('0 3 * * *', async () => {
            logger.info('Running WhatsApp audit log cleanup...');
            await this.clearLogs();
        }, { timezone: 'Asia/Kolkata' });

        this.isRunning = true;
        logger.info(`WhatsApp log cleanup enabled - daily at 3:00 AM IST, keeps the last ${WHATSAPP_LOG_RETENTION_DAYS} days`);
    }

    public stopAutomation(): void {
        if (!this.isRunning) {
            logger.warn('WhatsApp log cleanup service is not running');
            return;
        }
        if (this.cronTask) {
            this.cronTask.stop();
            this.cronTask = null;
        }
        this.isRunning = false;
        logger.info('WhatsApp log cleanup service stopped');
    }

    private async clearLogs(): Promise<void> {
        try {
            // 30 days is far beyond the day the class-link failure handler
            // reads back, so nothing it still needs is ever removed.
            const cutoff = new Date(Date.now() - WHATSAPP_LOG_RETENTION_DAYS * 24 * 60 * 60 * 1000);
            const result = await WhatsappLog.deleteMany({ createdAt: { $lt: cutoff } });
            logger.info(`WhatsApp audit log cleanup: deleted ${result.deletedCount} log(s)`);
        } catch (error: any) {
            logger.error(`Error clearing WhatsApp audit log: ${error?.message || error}`);
        }
    }
}

export default WhatsappLogCleanupService;
