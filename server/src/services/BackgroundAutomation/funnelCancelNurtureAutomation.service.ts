import 'dotenv/config';
import cron from 'node-cron';
import { env } from '@/config/configurations';
import FunnelLead from '@/models/Funnel/funnelLead.model';
import Funnel from '@/models/Funnel/funnel.model';
import Subscription from '@/models/Payments/subscription.model';
import Profile from '@/models/Profile/profile.model';
import { sendMsg91WaTemplate } from '@/services/Msg91/sendMsg91Otp.service';
import logger from '@/utils/logger';
import { isAutomationEnabled } from '@/services/AutomationControl/automationControl.service';
import {
    bodyValuesForStage,
    funnelLink,
    generateDiscountToken,
    isWithinSendWindow,
    legacyTemplateForStage,
    offerExpiresAt,
    packBodyValues
} from '@/services/Funnel/funnelNurture';
import { asTemplateStage, dueCancelStage, packTemplateForCancelStage } from '@/services/Funnel/funnelCancelNurture';
import { isMarketingOptedOut } from '@/services/Msg91/whatsappOptOut';
import { normalizeBillingInterval } from '@/services/Payments/billingInterval';

/** How far back a cancellation can still be in the sequence (C2 lands by day 2). */
const SEQUENCE_WINDOW_DAYS = 3;

/** Mandate states that mean a fresh checkout would be REFUSED right now. */
const LIVE_MANDATE_STATES = ['created', 'authenticated', 'active', 'pending', 'paused'];

/**
 * Sequence C: win-back follow-ups to someone who authorised the mandate, paid
 * the ₹99, and cancelled before the first monthly debit.
 *
 *   C1  2 hours after the cancellation   10% off, until midnight
 *   C2  next day, 11 AM                  20% off, until midnight, then we stop
 *
 * Runs every 15 minutes, one stage per person per run, at most once each ever,
 * only during the same civil hours as the pre-purchase sequence, and never to
 * someone who replied STOP. See funnelCancelNurture.ts for the templates.
 */
export class FunnelCancelNurtureAutomationService {
    private static instance: FunnelCancelNurtureAutomationService;
    private isRunning = false;
    private cronTask: ReturnType<typeof cron.schedule> | null = null;

    private constructor() {}

    public static getInstance(): FunnelCancelNurtureAutomationService {
        if (!FunnelCancelNurtureAutomationService.instance) {
            FunnelCancelNurtureAutomationService.instance = new FunnelCancelNurtureAutomationService();
        }
        return FunnelCancelNurtureAutomationService.instance;
    }

    public startAutomation(): void {
        if (this.isRunning) {
            logger.warn('Funnel cancel-nurture automation service is already running');
            return;
        }
        this.cronTask = cron.schedule('*/15 * * * *', async () => {
            await this.checkAndSend();
        }, { timezone: 'Asia/Kolkata' });

        this.isRunning = true;
        logger.info(
            `Funnel cancel-nurture automation enabled - every 15 min, stages at ` +
            `C1 +${env.funnelCancelNurtureStage1Minutes} min after cancellation / C2 next day ${env.funnelCancelNurtureStage2At}, ` +
            `halted ${env.funnelCancelNurtureIncludeHalted ? 'counts' : 'does NOT count'} as cancelled`
        );
    }

    public stopAutomation(): void {
        if (!this.isRunning) {
            logger.warn('Funnel cancel-nurture automation service is not running');
            return;
        }
        if (this.cronTask) {
            this.cronTask.stop();
            this.cronTask = null;
        }
        this.isRunning = false;
        logger.info('Funnel cancel-nurture automation service stopped');
    }

    /**
     * Whether she could actually act on the offer we are about to send.
     *
     * This is not a nicety. `createSubscription` refuses with 409
     * ALREADY_SUBSCRIBED while any mandate for the course is still live, and the
     * database enforces the same thing with a partial unique index — so an
     * end-of-cycle cancellation (row still `active` for days) would receive a
     * 20%-off link that cannot be redeemed until long after the offer expired.
     *
     * Checking the same states the checkout checks also gives a second thing for
     * free: someone who cancelled and then re-subscribed is live again, so the
     * sequence stops without needing its own "has she come back?" rule.
     */
    private async canCheckOutAgain(studentId: any, courseId: any): Promise<boolean> {
        const live = await Subscription.findOne({
            student_id: studentId,
            course_id: courseId,
            state: { $in: LIVE_MANDATE_STATES }
        }).select('_id').lean();
        return !live;
    }

    /** Public so it can be triggered manually for testing. */
    public async checkAndSend(now: Date = new Date()): Promise<void> {
        try {
            if (!(await isAutomationEnabled('funnel_cancel_nurture'))) {
                logger.info('Funnel cancel-nurture automation is disabled — skipping this run.');
                return;
            }

            if (!isWithinSendWindow(now)) {
                return; // Outside civil hours; a later tick will pick these up.
            }

            // The last stage plus a day of slack. A cancellation older than that
            // is left alone rather than being sent "still thinking it over?"
            // about a decision made weeks ago.
            const oldestRelevant = new Date(now.getTime() - SEQUENCE_WINDOW_DAYS * 24 * 60 * 60 * 1000);

            const leftStates = env.funnelCancelNurtureIncludeHalted
                ? ['cancelled', 'halted']
                : ['cancelled'];

            const cancelled = await Subscription.find({
                cancel_requested_at: { $ne: null, $gte: oldestRelevant },
                // She paid the upfront at some point. Set once on authentication
                // and never cleared, so it survives the cancellation — unlike
                // `state`, which is why this is the field that defines "bought".
                authenticated_at: { $ne: null },
                // ...and never reached a recurring debit. last_charge_at is
                // written ONLY by handleCharged (mirrorEntity does not touch
                // it), so a null here genuinely means no ₹1000 ever cleared.
                last_charge_at: null,
                paid_count: { $lte: 0 },
                state: { $in: leftStates }
            })
                .select('student_id course_id funnel_id cancel_requested_at state')
                .sort({ cancel_requested_at: 1 })
                .lean();

            if (cancelled.length === 0) return;

            // Funnels are few and shared; resolve each one once.
            const funnelIds = [...new Set((cancelled as any[]).map((s) => String(s.funnel_id)).filter((id) => id && id !== 'null'))];
            const funnels = await Funnel.find({ _id: { $in: funnelIds } })
                .select('slug course_id offer.recurring_amount offer.recurring_interval')
                .lean();
            const funnelById = new Map((funnels as any[]).map((f) => [String(f._id), f]));

            let sentCount = 0;

            for (const sub of cancelled as any[]) {
                try {
                    const funnel = funnelById.get(String(sub.funnel_id));
                    if (!funnel?.slug) {
                        logger.warn(`Cancel nurture: subscription ${sub._id} has no resolvable funnel — skipping`);
                        continue;
                    }

                    // The quiz answers are what make these templates personal —
                    // her week and her concern. Without a lead there is nothing
                    // to fill them with, so there is no message to send.
                    const lead: any = await FunnelLead.findOne({
                        profile_id: sub.student_id,
                        funnel_slug: funnel.slug
                    })
                        .sort({ createdAt: -1 })
                        .lean();

                    if (!lead) {
                        logger.warn(`Cancel nurture: no funnel lead for profile ${sub.student_id} on "${funnel.slug}" — skipping`);
                        continue;
                    }

                    const stage = dueCancelStage(
                        new Date(sub.cancel_requested_at),
                        lead.cancel_nurture_sent || [],
                        now,
                        // Spacing counts the pre-purchase sequence too: she does
                        // not experience these as two separate systems.
                        lead.cancel_nurture_last_sent_at || lead.nurture_last_sent_at
                    );
                    if (!stage) continue;

                    // C1/C2's own copy once approved; until then the older
                    // nurture templates 2 and 3, so the sequence never goes silent.
                    // The offer link opens the funnel's CURRENT plan, so the
                    // price and wording follow the funnel, not her old mandate.
                    const interval = normalizeBillingInterval(funnel.offer?.recurring_interval);
                    const packTemplate = packTemplateForCancelStage(stage.key, interval);
                    const template = packTemplate ?? legacyTemplateForStage(asTemplateStage(stage).key);
                    if (!template) continue;

                    if (!(await this.canCheckOutAgain(sub.student_id, sub.course_id))) {
                        // Either the cancellation has not taken effect yet, or
                        // she has already come back. Both mean: say nothing.
                        continue;
                    }

                    const profile: any = await Profile.findById(sub.student_id)
                        .select('first_name phone whatsapp_marketing_opt_out_at')
                        .lean();
                    if (isMarketingOptedOut(profile)) continue; // replied STOP
                    const phone = profile?.phone;
                    if (!phone) {
                        logger.warn(`Cancel nurture: profile ${sub.student_id} has no phone — skipping`);
                        continue;
                    }
                    const name = (profile?.first_name || '').trim() || 'there';

                    const discountToken = generateDiscountToken();
                    const link = funnelLink(funnel.slug, discountToken);

                    const bodyValues = packTemplate
                        ? packBodyValues(asTemplateStage(stage), name, link, funnel.offer?.recurring_amount, interval)
                        : bodyValuesForStage(asTemplateStage(stage), lead, name, link);
                    if (!bodyValues) {
                        logger.warn(`Cancel nurture: lead ${lead._id} cannot fill ${stage.key} (missing week or monthly price) — skipping`);
                        continue;
                    }

                    // Persist the offer BEFORE sending, for the same reason the
                    // pre-purchase sequence does: a live link whose discount
                    // does not exist is strictly worse than one that works a
                    // moment early.
                    await FunnelLead.updateOne(
                        { _id: lead._id },
                        {
                            $set: {
                                discount_token: discountToken,
                                discount_percent: stage.discountPercent,
                                discount_expires_at: offerExpiresAt(now, packTemplate ? 'pack' : 'legacy')
                            }
                        }
                    );

                    const result = await sendMsg91WaTemplate(phone, template, { bodyValues });

                    if (result.success) {
                        await FunnelLead.updateOne(
                            { _id: lead._id },
                            {
                                $addToSet: { cancel_nurture_sent: stage.key },
                                $set: { cancel_nurture_last_sent_at: now }
                            }
                        );
                        sentCount++;
                        logger.info(`Funnel cancel-nurture ${stage.key} sent to ${phone} (lead ${lead._id}, ${stage.discountPercent}% off)`);
                    } else {
                        // Not marked as sent, so the next tick retries it.
                        logger.error(`Funnel cancel-nurture ${stage.key} FAILED for ${phone}: ${result.message} — will retry`);
                    }
                } catch (error: any) {
                    logger.error(`Error processing cancel nurture for subscription ${sub?._id}: ${error.message}`);
                }
            }

            if (sentCount > 0) {
                logger.info(`Funnel cancel-nurture: ${sentCount} message(s) sent this run`);
            }
        } catch (error: any) {
            logger.error(`Error in funnel cancel-nurture checkAndSend: ${error.message}`);
        }
    }
}

export default FunnelCancelNurtureAutomationService;
