import { Request, Response } from 'express';
import asyncHandler from '@/utils/asynchandler';
import serviceResponse from '@/utils/serviceResponse';
import { ExpiryNotificationCronService } from '../cron/expiryNotification.cron';

class ExpiryNotificationTestController {
    public triggerRun = asyncHandler(async (_req: Request, res: Response) => {
        const cron = ExpiryNotificationCronService.getInstance();
        const summary = await cron.runOnce();
        return res.status(200).json(
            new serviceResponse(true, 200, 'Expiry notification batch executed', summary)
        );
    });

    public getStatus = asyncHandler(async (_req: Request, res: Response) => {
        const cron = ExpiryNotificationCronService.getInstance();
        return res.status(200).json(
            new serviceResponse(true, 200, 'Expiry notification cron status', cron.getStatus())
        );
    });
}

export default new ExpiryNotificationTestController();
