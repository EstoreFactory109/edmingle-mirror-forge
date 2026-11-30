import 'dotenv/config';
import cron from 'node-cron';
import Subscription from '@/models/Payments/subscription.model';
import Profile from '@/models/Profile/profile.model';
import { sendMsg91WaTemplate } from '@/services/Msg91/sendMsg91Otp.service';
import { isAutomationEnabled } from '@/services/AutomationControl/automationControl.service';
import { isWithinSendWindow } from '@/services/Funnel/funnelNurture';
import { demoWeekBodyValues, dueDemoWeekSlots, templateForDemoWeek } from '@/services/Funnel/funnelDemoWeek';
import { isMarketingOptedOut } from '@/services/Msg91/whatsappOptOut';
import { normalizeBillingInterval } from '@/services/Payments/billingInterval';
import logger from '@/utils/logger';

/** A demo week is 7 days; one more of slack covers a late Saturday reminder. */
const DEMO_WEEK_WINDOW_DAYS = 8;

/**
 * Sends the ₹99 demo week's WhatsApps (B1, B4, B5, B7, B8 — see funnelDemoWeek
 * for the schedule and the rules).
 *
 * Every 5 minutes, so the 1-hour-before-live reminder lands on time. Each
 * message is claimed on the subscription before it is sent and released if
 * MSG91 rejects it, so overlapping ticks cannot double-send and a failure is
 * retried until the message would no longer be true.
 */
export class FunnelDemoWeekAutomationService {
    private static instance: FunnelDemoWeekAutomationService;
    private isRunning = false;
    private cronTask: ReturnType<typeof cron.schedule> | null = null;

    private constructor() {}

    public static getInstance(): FunnelDemoWeekAutomationService {
        if (!FunnelDemoWeekAutomationService.instance) {
            FunnelDemoWeekAutomationService.instance = new FunnelDemoWeekAutomationService();
        }
        return FunnelDemoWeekAutomationService.instance;
    }

    public startAutomation(): void {
        if (this.isRunning) {
            logger.warn('Funnel demo-week automation service is already running');
            return;
        }
        this.cronTask = cron.schedule('*/5 * * * *', async () => {
            await this.checkAndSend();
        }, { timezone: 'Asia/Kolkata' });
        this.isRunning = true;
        logger.info('Funnel demo-week automation enabled - every 5 min (welcome, Friday, Saturday live, day 5, day 6)');
    }

    public stopAutomation(): void {
        if (!this.isRunning) return;
        this.cronTask?.stop();
        this.cronTask = null;
        this.isRunning = false;
        logger.info('Funnel demo-week automation service stopped');
    }

    /** Public so it can be triggered manually for testing. */
    public async checkAndSend(now: Date = new Date()): Promise<void> {
        try {
            if (!(await isAutomationEnabled('funnel_demo_week'))) return;

            const subs = await Subscription.find({
                funnel_id: { $ne: null },
                upfront_amount_paise: { $gt: 0 },
                authenticated_at: { $ne: null, $gte: new Date(now.getTime() - DEMO_WEEK_WINDOW_DAYS * 24 * 60 * 60 * 1000) }
            })
                .select('student_id authenticated_at demo_week_sent state cancel_requested_at start_at recurring_amount_paise billing_interval')
                .lean();
            if (subs.length === 0) return;

            const inQuietHours = !isWithinSendWindow(now);
            let sentCount = 0;

            for (const sub of subs as any[]) {
                try {
                    const profile: any = await Profile.findById(sub.student_id)
                        .select('first_name phone whatsapp_marketing_opt_out_at')
                        .lean();
                    if (!profile?.phone) continue;
                    const name = (profile.first_name || '').trim() || 'there';

                    const slots = dueDemoWeekSlots(sub, now, { optedOut: isMarketingOptedOut(profile), inQuietHours });
                    for (const slot of slots) {
                        const template = templateForDemoWeek(slot.key, normalizeBillingInterval(sub.billing_interval));
                        if (!template) continue; // not approved yet
                        const bodyValues = demoWeekBodyValues(slot, name, sub);
                        if (!bodyValues) continue;

                        const claim = await Subscription.updateOne(
                            { _id: sub._id, demo_week_sent: { $ne: slot.key } },
                            { $addToSet: { demo_week_sent: slot.key } }
                        );
                        if (claim.modifiedCount === 0) continue; // another tick has it

                        const result = await sendMsg91WaTemplate(profile.phone, template, { bodyValues });
                        if (result.success) {
                            sentCount++;
                            logger.info(`Funnel demo-week ${slot.key} sent to ${profile.phone} (subscription ${sub._id})`);
                        } else {
                            await Subscription.updateOne({ _id: sub._id }, { $pull: { demo_week_sent: slot.key } });
                            logger.error(`Funnel demo-week ${slot.key} FAILED for ${profile.phone}: ${result.message} — will retry`);
                        }
                    }
                } catch (error: any) {
                    logger.error(`Error processing demo week for subscription ${sub?._id}: ${error.message}`);
                }
            }

            if (sentCount > 0) logger.info(`Funnel demo-week: ${sentCount} message(s) sent this run`);
        } catch (error: any) {
            logger.error(`Error in funnel demo-week checkAndSend: ${error.message}`);
        }
    }
}

export default FunnelDemoWeekAutomationService;
