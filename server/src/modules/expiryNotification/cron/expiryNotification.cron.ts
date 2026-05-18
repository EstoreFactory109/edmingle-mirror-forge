import cron, { ScheduledTask } from 'node-cron';
import { EXPIRY_NOTIFICATION_CONSTANTS } from '../constants/expiryNotification.constants';
import { buildExpiryNotificationService } from '..';
import type { ExpiryNotificationService } from '../services/expiryNotification.service';
import { slog } from '../utils/structuredLog';

/**
 * Singleton cron entry — thin shell. Owns scheduling only; the service owns
 * the actual work. To replace node-cron with EventBridge Scheduler later,
 * swap this file for an HTTP route that calls runOnce().
 */
export class ExpiryNotificationCronService {
    private static instance: ExpiryNotificationCronService;
    private scheduledTask: ScheduledTask | null = null;
    private isRunning = false;
    private cronExpression: string;
    private timezone: string;

    private constructor(
        private readonly service: ExpiryNotificationService,
        cronExpression?: string,
        timezone?: string
    ) {
        this.cronExpression = cronExpression
            ?? process.env.EXPIRY_NOTIFICATION_CRON
            ?? EXPIRY_NOTIFICATION_CONSTANTS.DEFAULT_CRON_EXPRESSION;
        this.timezone = timezone
            ?? process.env.EXPIRY_NOTIFICATION_TZ
            ?? EXPIRY_NOTIFICATION_CONSTANTS.DEFAULT_TIMEZONE;
    }

    public static getInstance(): ExpiryNotificationCronService {
        if (!ExpiryNotificationCronService.instance) {
            ExpiryNotificationCronService.instance = new ExpiryNotificationCronService(
                buildExpiryNotificationService()
            );
        }
        return ExpiryNotificationCronService.instance;
    }

    public startAutomation(): void {
        if (this.isRunning) {
            slog.warn('expiry-notification.cron.already_running', { schedule: this.cronExpression });
            return;
        }
        if (process.env.EXPIRY_NOTIFICATION_DISABLED === 'true') {
            slog.warn('expiry-notification.cron.disabled_by_env');
            return;
        }
        if (!cron.validate(this.cronExpression)) {
            slog.error('expiry-notification.cron.invalid_expression', { expression: this.cronExpression });
            return;
        }

        this.scheduledTask = cron.schedule(
            this.cronExpression,
            async () => {
                try {
                    await this.service.runDailyBatch();
                } catch (error: any) {
                    slog.error('expiry-notification.cron.unhandled', {
                        errorMessage: error?.message ?? String(error)
                    });
                }
            },
            { timezone: this.timezone }
        );
        this.isRunning = true;
        slog.info('expiry-notification.cron.scheduled', {
            schedule: this.cronExpression,
            timezone: this.timezone,
            provider: this.service.getProviderName()
        });
    }

    public stopAutomation(): void {
        if (!this.isRunning) return;
        this.scheduledTask?.stop();
        this.scheduledTask = null;
        this.isRunning = false;
        slog.info('expiry-notification.cron.stopped', {});
    }

    public getStatus(): { isRunning: boolean; schedule: string; timezone: string; provider: string } {
        return {
            isRunning: this.isRunning,
            schedule: this.cronExpression,
            timezone: this.timezone,
            provider: this.service.getProviderName()
        };
    }

    public async runOnce() {
        return this.service.runDailyBatch();
    }
}

export default ExpiryNotificationCronService;
