import 'dotenv/config';
import cron from 'node-cron';
import WhatsappLog from '@/models/AuditLog/whatsappLog.model';
import logger from '@/utils/logger';

/**
 * Wipes the WhatsApp audit log every Sunday at 11:59 AM IST to keep storage
 * bounded. The log is an at-a-glance "are messages going out" trail, not a
 * permanent record — so a weekly clear is intentional.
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

        // 'minute hour * * day-of-week' → 11:59 every Sunday (0), in IST.
        this.cronTask = cron.schedule('59 11 * * 0', async () => {
            logger.info('Running weekly WhatsApp audit log cleanup...');
            await this.clearLogs();
        }, { timezone: 'Asia/Kolkata' });

        this.isRunning = true;
        logger.info('WhatsApp log cleanup enabled - wipes audit log every Sunday at 11:59 AM IST');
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
            // Class links from the last day stay: the failure handler still
            // reads them to retry, to avoid double alerts, and to see later sends.
            const dayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);
            const result = await WhatsappLog.deleteMany({
                $or: [{ 'context.kind': { $ne: 'class_link' } }, { createdAt: { $lt: dayAgo } }]
            });
            logger.info(`WhatsApp audit log cleanup: deleted ${result.deletedCount} log(s)`);
        } catch (error: any) {
            logger.error(`Error clearing WhatsApp audit log: ${error?.message || error}`);
        }
    }
}

export default WhatsappLogCleanupService;
