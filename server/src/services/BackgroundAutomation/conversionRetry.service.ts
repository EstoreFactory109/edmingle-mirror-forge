import 'dotenv/config';
import cron from 'node-cron';
import logger from '@/utils/logger';
import { retryPendingConversions } from '@/services/Tracking/funnelConversions';

/**
 * Re-sends funnel conversions (sign-up, ₹99, first month) that have not reached
 * Meta: a Graph API blip, or anything that happened before the CAPI token was
 * set. Meta stops accepting an event after 7 days, so the sweep only looks that
 * far back; each send claims its own stamp, so a sweep overlapping a live send
 * cannot report anything twice.
 */
export class ConversionRetryAutomationService {
    private static instance: ConversionRetryAutomationService;
    private isRunning = false;
    private cronTask: ReturnType<typeof cron.schedule> | null = null;

    private constructor() {}

    public static getInstance(): ConversionRetryAutomationService {
        if (!ConversionRetryAutomationService.instance) {
            ConversionRetryAutomationService.instance = new ConversionRetryAutomationService();
        }
        return ConversionRetryAutomationService.instance;
    }

    public startAutomation(): void {
        if (this.isRunning) {
            logger.warn('Conversion retry service is already running');
            return;
        }

        this.cronTask = cron.schedule('*/30 * * * *', async () => {
            try {
                await retryPendingConversions();
            } catch (error: any) {
                logger.error(`Conversion retry sweep failed: ${error?.message ?? error}`);
            }
        }, { timezone: 'Asia/Kolkata' });

        this.isRunning = true;
        logger.info('Conversion retry enabled - re-sends unreported Meta conversions every 30 minutes');
    }

    public stopAutomation(): void {
        if (!this.isRunning) return;
        this.cronTask?.stop();
        this.cronTask = null;
        this.isRunning = false;
        logger.info('Conversion retry service stopped');
    }
}
