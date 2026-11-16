import 'dotenv/config';
import cron from 'node-cron';
import { env } from '@/config/configurations';
import Subscription from '@/models/Payments/subscription.model';
import Profile from '@/models/Profile/profile.model';
import { sendMsg91WaTemplate } from '@/services/Msg91/sendMsg91Otp.service';
import logger from '@/utils/logger';
import { isAutomationEnabled } from '@/services/AutomationControl/automationControl.service';
import { isWithinSendWindow } from '@/services/Funnel/funnelNurture';
import { atIstClock, endOfIstDay } from '@/services/Funnel/funnelSchedule';

/**
 * The day-2 "thank you, here's a free bonus" WhatsApp (Fix Pack B3): a link to
 * Rita's Q&A video library, sent at 6 PM on day 2 of the ₹99 demo week.
 *
 * Deliberately NOT part of the nurture or cancel-nurture sequences, and not
 * gated on whether the mandate is still alive. Those two sequences exist to
 * sell; this one exists to thank someone who already bought, so it fires
 * once, unconditionally, off the one fact that is permanently true once it
 * happens — she paid. Gating it on "still subscribed" would mean almost
 * nobody ever receives it: every real funnel buyer checked in production so
 * far cancelled the mandate within minutes of paying.
 *
 * Runs every 15 minutes, same civil-hours window as the other funnel
 * messages, and sends at most once per subscription — tracked on the
 * subscription row itself rather than per student+funnel, so a genuine
 * re-subscribe earns its own day-2 message on its own schedule rather than
 * being silently skipped as "already sent".
 */

/** Day 2 at 6 PM IST, and no later than the end of day 3. */
export function isBonusDue(authenticatedAt: Date, now: Date): boolean {
    const dueAt = atIstClock(authenticatedAt, 1, env.funnelBonusAt);
    return now >= dueAt && now < endOfIstDay(atIstClock(authenticatedAt, 2, "12:00"));
}


export class FunnelBonusAutomationService {
    private static instance: FunnelBonusAutomationService;
    private isRunning = false;
    private cronTask: ReturnType<typeof cron.schedule> | null = null;

    private constructor() {}

    public static getInstance(): FunnelBonusAutomationService {
        if (!FunnelBonusAutomationService.instance) {
            FunnelBonusAutomationService.instance = new FunnelBonusAutomationService();
        }
        return FunnelBonusAutomationService.instance;
    }

    public startAutomation(): void {
        if (this.isRunning) {
            logger.warn('Funnel bonus automation service is already running');
            return;
        }
        this.cronTask = cron.schedule('*/15 * * * *', async () => {
            await this.checkAndSend();
        }, { timezone: 'Asia/Kolkata' });

        this.isRunning = true;
        logger.info(
            `Funnel bonus automation enabled - every 15 min, day 2 at ${env.funnelBonusAt} IST, ` +
            `sent regardless of later cancellation`
        );
    }

    public stopAutomation(): void {
        if (!this.isRunning) {
            logger.warn('Funnel bonus automation service is not running');
            return;
        }
        if (this.cronTask) {
            this.cronTask.stop();
            this.cronTask = null;
        }
        this.isRunning = false;
        logger.info('Funnel bonus automation service stopped');
    }

    /** Public so it can be triggered manually for testing. */
    public async checkAndSend(now: Date = new Date()): Promise<void> {
        try {
            if (!(await isAutomationEnabled('funnel_bonus'))) {
                logger.info('Funnel bonus automation is disabled — skipping this run.');
                return;
            }

            const template = env.msg91WaFunnelBonusTemplate;
            if (!template) {
                // Approved templates arrive one at a time across this whole
                // project; staying quiet until it's configured is the same
                // convention every other stage already follows.
                return;
            }

            if (!isWithinSendWindow(now)) {
                return; // Outside civil hours; a later tick will pick these up.
            }

            // B3: day 2 of her demo week (day 1 = the day she paid), 6 PM
            // IST. A message that missed its evening (quiet hours, an outage)
            // still goes the next day, but one picked up later than that is
            // left alone rather than sent a "day 2" bonus days late.
            const candidates = await Subscription.find({
                funnel_id: { $ne: null },
                authenticated_at: { $ne: null, $gte: new Date(now.getTime() - 3 * 24 * 60 * 60 * 1000) },
                free_bonus_sent_at: null
            })
                .select('student_id authenticated_at')
                .sort({ authenticated_at: 1 })
                .lean();
            const due = (candidates as any[]).filter((sub) => isBonusDue(new Date(sub.authenticated_at), now));

            if (due.length === 0) return;

            let sentCount = 0;

            for (const sub of due as any[]) {
                try {
                    const profile: any = await Profile.findById(sub.student_id)
                        .select('first_name phone')
                        .lean();
                    const phone = profile?.phone;
                    if (!phone) {
                        logger.warn(`Funnel bonus: subscription ${sub._id} has no phone on profile ${sub.student_id} — skipping`);
                        continue;
                    }
                    const name = (profile?.first_name || '').trim() || 'there';

                    const result = await sendMsg91WaTemplate(phone, template, {
                        bodyValues: [name],
                        // The playlist is one fixed URL for everyone, so the
                        // template's button is approved as a fully static
                        // link with no {{1}} — nothing to pass here. If a
                        // future template DOES carry a dynamic button, this
                        // is where env.funnelBonusVideoUrl would be wired in.
                    });

                    if (result.success) {
                        await Subscription.updateOne(
                            { _id: sub._id },
                            { $set: { free_bonus_sent_at: new Date() } }
                        );
                        sentCount++;
                        logger.info(`Funnel bonus sent to ${phone} (subscription ${sub._id})`);
                    } else {
                        // Not marked as sent, so the next tick retries it.
                        logger.error(`Funnel bonus FAILED for ${phone}: ${result.message} — will retry`);
                    }
                } catch (error: any) {
                    logger.error(`Error processing funnel bonus for subscription ${sub?._id}: ${error.message}`);
                }
            }

            if (sentCount > 0) {
                logger.info(`Funnel bonus: ${sentCount} message(s) sent this run`);
            }
        } catch (error: any) {
            logger.error(`Error in funnel bonus checkAndSend: ${error.message}`);
        }
    }
}

export default FunnelBonusAutomationService;
