import 'dotenv/config';
import cron from 'node-cron';
import logger from '@/utils/logger';
import { isAutomationEnabled } from '@/services/AutomationControl/automationControl.service';
import { processClassLinkFailures } from '@/services/Msg91/classLinkFailure';

/**
 * Every minute: retries class-link WhatsApps that failed for a temporary reason
 * (up to 3 times) and alerts the support team on WhatsApp about the ones that
 * cannot be delivered. The rules live in services/Msg91/classLinkFailure.ts.
 *
 * Every minute because the retries are 2, 5 and 10 minutes apart and a class
 * link is only useful before the class starts.
 */
export class ClassLinkFailureAutomationService {
    private static instance: ClassLinkFailureAutomationService;
    private isRunning = false;
    private isSweeping = false;
    private cronTask: ReturnType<typeof cron.schedule> | null = null;

    private constructor() {}

    public static getInstance(): ClassLinkFailureAutomationService {
        if (!ClassLinkFailureAutomationService.instance) {
            ClassLinkFailureAutomationService.instance = new ClassLinkFailureAutomationService();
        }
        return ClassLinkFailureAutomationService.instance;
    }

    public startAutomation(): void {
        if (this.isRunning) {
            logger.warn('Class-link failure automation is already running');
            return;
        }
        this.cronTask = cron.schedule('* * * * *', async () => {
            await this.sweep();
        }, { timezone: 'Asia/Kolkata' });
        this.isRunning = true;
        logger.info('Class-link failure automation enabled - retries and support alerts every minute');
    }

    public stopAutomation(): void {
        if (!this.isRunning) return;
        this.cronTask?.stop();
        this.cronTask = null;
        this.isRunning = false;
        logger.info('Class-link failure automation stopped');
    }

    /** Public so it can be run by hand. Skips if the previous sweep is still going. */
    public async sweep(): Promise<void> {
        if (this.isSweeping) return;
        this.isSweeping = true;
        try {
            if (!(await isAutomationEnabled('class_link_failure_handling'))) return;
            const counts = await processClassLinkFailures();
            if (Object.keys(counts).length > 0) {
                logger.info(`Class-link failure sweep: ${JSON.stringify(counts)}`);
            }
        } catch (error: any) {
            logger.error(`Class-link failure sweep failed: ${error?.message ?? error}`);
        } finally {
            this.isSweeping = false;
        }
    }
}

export default ClassLinkFailureAutomationService;
