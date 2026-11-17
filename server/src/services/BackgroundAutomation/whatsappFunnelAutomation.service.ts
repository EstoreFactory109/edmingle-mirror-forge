import cron from 'node-cron';
import logger from '@/utils/logger';
import { sendDueGoAheads, sendDueIntroFollowUps } from '@/services/WhatsappFunnel/whatsappFunnel.service';

/**
 * WhatsApp funnel, short flow: retries the payment link 5 minutes after the
 * plan when it could not be created with it (sendDueGoAheads), and sends the
 * introduction class 30 minutes after the link to anyone who has not paid
 * (sendDueIntroFollowUps). Does nothing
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
                await sendDueIntroFollowUps();
            } catch (error: any) {
                logger.error(`WhatsApp funnel automation failed: ${error?.message ?? error}`);
            } finally {
                this.busy = false;
            }
        }, { timezone: 'Asia/Kolkata' });
        logger.info('WhatsApp funnel automation enabled - payment link retry after the plan (short flow)');
    }

    public stopAutomation(): void {
        this.cronTask?.stop();
        this.cronTask = null;
    }
}
