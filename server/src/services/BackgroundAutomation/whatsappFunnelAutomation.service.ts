import cron from 'node-cron';
import logger from '@/utils/logger';
import { sendDueGoAheads } from '@/services/WhatsappFunnel/whatsappFunnel.service';

/**
 * WhatsApp funnel, short flow: sends the payment link 5 minutes after the plan
 * (sendDueGoAheads). Every minute, so the wait is 5–6 minutes. Does nothing
 * while the "WhatsApp Funnel" switch is off.
 */
export class WhatsappFunnelAutomationService {
    private static instance: WhatsappFunnelAutomationService;
    private cronTask: ReturnType<typeof cron.schedule> | null = null;
    private busy = false;

    private constructor() {}

    public static getInstance(): WhatsappFunnelAutomationService {
        if (!WhatsappFunnelAutomationService.instance) {
            WhatsappFunnelAutomationService.instance = new WhatsappFunnelAutomationService();
        }
        return WhatsappFunnelAutomationService.instance;
    }

    public startAutomation(): void {
        if (this.cronTask) {
            logger.warn('WhatsApp funnel automation is already running');
            return;
        }
        this.cronTask = cron.schedule('* * * * *', async () => {
            if (this.busy) return;
            this.busy = true;
            try {
                await sendDueGoAheads();
            } catch (error: any) {
                logger.error(`WhatsApp funnel automation failed: ${error?.message ?? error}`);
            } finally {
                this.busy = false;
            }
        }, { timezone: 'Asia/Kolkata' });
        logger.info('WhatsApp funnel automation enabled - payment link 5 min after the plan (short flow)');
    }

    public stopAutomation(): void {
        this.cronTask?.stop();
        this.cronTask = null;
    }
}
