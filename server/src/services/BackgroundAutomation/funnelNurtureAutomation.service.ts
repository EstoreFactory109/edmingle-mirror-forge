import 'dotenv/config';
import cron from 'node-cron';
import { env } from '@/config/configurations';
import FunnelLead from '@/models/Funnel/funnelLead.model';
import Funnel from '@/models/Funnel/funnel.model';
import Subscription from '@/models/Payments/subscription.model';
import Enrollment from '@/models/EnrollmentAndStudentManagement/enrollments.model';
import Profile from '@/models/Profile/profile.model';
import { sendMsg91WaTemplate } from '@/services/Msg91/sendMsg91Otp.service';
import mintForRecipients from '@/services/WebinarLink/webinarLink.service';
import logger from '@/utils/logger';
import { isAutomationEnabled } from '@/services/AutomationControl/automationControl.service';
import {
    bodyValuesForStage,
    dueStage,
    funnelLink,
    generateDiscountToken,
    isWithinSendWindow,
    offerExpiresAt,
    packBodyValues,
    templateForStage
} from '@/services/Funnel/funnelNurture';
import { isMarketingOptedOut } from '@/services/Msg91/whatsappOptOut';
import { normalizeBillingInterval } from '@/services/Payments/billingInterval';

/** How far back a lead can still be in the sequence (A3 lands by day 3). */
const SEQUENCE_WINDOW_DAYS = 4;

/**
 * Sequence A: follow-ups to someone who finished the funnel quiz but never paid.
 *
 *   A1  45 min after sign-up     her saved plan — no discount
 *   A2  next day, 7 PM           10% off the monthly plan, until midnight
 *   A3  the day after A2, 11 AM  20% off, until midnight, then we stop
 *
 * Runs every 15 minutes. One stage per lead per run, at most once each ever,
 * and only between the configured IST hours — see funnelNurture.ts for why each
 * of those is deliberate rather than incidental.
 *
 * Stops when she buys or replies STOP.
 *
 * STOPS THE MOMENT SHE BUYS. Purchase is read from the payment records rather
 * than from FunnelLead.converted_at, which exists on the model but is never
 * written by anything today; trusting it would mean messaging paying customers
 * a discount for something they already own.
 */
export class FunnelNurtureAutomationService {
    private static instance: FunnelNurtureAutomationService;
    private isRunning = false;
    private cronTask: ReturnType<typeof cron.schedule> | null = null;

    private constructor() {}

    public static getInstance(): FunnelNurtureAutomationService {
        if (!FunnelNurtureAutomationService.instance) {
            FunnelNurtureAutomationService.instance = new FunnelNurtureAutomationService();
        }
        return FunnelNurtureAutomationService.instance;
    }

    public startAutomation(): void {
        if (this.isRunning) {
            logger.warn('Funnel nurture automation service is already running');
            return;
        }
        // Every 15 minutes: A1 lands within a quarter-hour of its 45 minutes,
        // and the persisted per-stage dedup makes every tick idempotent.
        this.cronTask = cron.schedule('*/15 * * * *', async () => {
            await this.checkAndSend();
        }, { timezone: 'Asia/Kolkata' });

        this.isRunning = true;
        logger.info(
            `Funnel nurture automation enabled - every 15 min, A1 +${env.funnelNurtureStage1Minutes} min / ` +
            `A2 next day ${env.funnelNurtureStage2At} / A3 day after A2 ${env.funnelNurtureStage3At}, ` +
            `sending ${env.funnelNurtureSendFromHourIst}:00-${env.funnelNurtureSendToHourIst}:00 IST`
        );
    }

    public stopAutomation(): void {
        if (!this.isRunning) {
            logger.warn('Funnel nurture automation service is not running');
            return;
        }
        if (this.cronTask) {
            this.cronTask.stop();
            this.cronTask = null;
        }
        this.isRunning = false;
        logger.info('Funnel nurture automation service stopped');
    }

    /**
     * Whether this person has already committed money for this course.
     *
     * Checks BOTH records on purpose. A Razorpay mandate produces a Subscription
     * as soon as it is authenticated, while the Enrollment may be written by a
     * different path a moment later; either one appearing must stop the
     * sequence, so we look for whichever lands first.
     *
     * `authenticated_at` is checked in ADDITION to the live states, and that
     * clause is what keeps this sequence and the win-back sequence apart. Once
     * she cancels, her state is no longer in the list above — so without it she
     * would silently re-enter this sequence on the REGISTRATION clock and be
     * offered the same discounts twice, from two automations, at two different
     * times. `authenticated_at` is stamped once when she pays and never
     * cleared, so "has she ever paid" survives the cancellation.
     */
    private async hasPurchased(studentId: any, courseId: any): Promise<boolean> {
        if (!studentId || !courseId) return false;

        const subscription = await Subscription.findOne({
            student_id: studentId,
            course_id: courseId,
            $or: [
                { state: { $in: ['authenticated', 'active', 'pending', 'halted', 'completed'] } },
                { authenticated_at: { $ne: null } }
            ]
        }).select('_id').lean();
        if (subscription) return true;

        const enrollment = await Enrollment.findOne({
            student_id: studentId,
            course_id: courseId,
            status: { $ne: 'inactive' }
        }).select('_id').lean();
        return Boolean(enrollment);
    }

    /** Public so it can be triggered manually for testing. */
    public async checkAndSend(now: Date = new Date()): Promise<void> {
        try {
            if (!(await isAutomationEnabled('funnel_nurture'))) {
                logger.info('Funnel nurture automation is disabled — skipping this run.');
                return;
            }

            if (!isWithinSendWindow(now)) {
                return; // Outside civil hours; a later tick will pick these up.
            }

            // Only leads young enough to still be in the sequence. The window is
            // the last stage plus a day of slack, so a lead that has fallen far
            // behind (feature switched on late, long outage) is left alone
            // rather than sent a "still thinking it over?" about last month.
            const oldestRelevant = new Date(now.getTime() - SEQUENCE_WINDOW_DAYS * 24 * 60 * 60 * 1000);

            const leads = await FunnelLead.find({
                createdAt: { $gte: oldestRelevant },
                converted_at: null
            })
                .sort({ createdAt: 1 })
                .lean();

            if (leads.length === 0) return;

            // Funnels are few and shared across leads; resolve each once.
            const slugs = [...new Set((leads as any[]).map((l) => l.funnel_slug).filter(Boolean))];
            const funnels = await Funnel.find({ slug: { $in: slugs } })
                .select('slug course_id status demo_video_url offer.recurring_amount offer.recurring_interval')
                .lean();
            const funnelBySlug = new Map((funnels as any[]).map((f) => [f.slug, f]));

            let sentCount = 0;

            for (const lead of leads as any[]) {
                try {
                    const stage = dueStage(new Date(lead.createdAt), lead.nurture_sent || [], now, lead.nurture_last_sent_at);
                    if (!stage) continue;

                    const funnel = funnelBySlug.get(lead.funnel_slug);
                    if (!funnel?.course_id) {
                        logger.warn(`Funnel nurture: lead ${lead._id} has no resolvable funnel/course (slug "${lead.funnel_slug}") — skipping`);
                        continue;
                    }
                    const interval = normalizeBillingInterval(funnel.offer?.recurring_interval);

                    const chosen = templateForStage(stage.key, interval);
                    if (!chosen) {
                        // Approved templates arrive one at a time; skip just this
                        // stage rather than stalling the whole sequence.
                        continue;
                    }

                    if (await this.hasPurchased(lead.profile_id, funnel.course_id)) {
                        // Bought since registering. Stamp it so she drops out of
                        // the query entirely from here on.
                        await FunnelLead.updateOne(
                            { _id: lead._id },
                            { $set: { converted_at: new Date() } }
                        );
                        continue;
                    }

                    const profile: any = await Profile.findById(lead.profile_id)
                        .select('first_name phone whatsapp_marketing_opt_out_at')
                        .lean();
                    if (isMarketingOptedOut(profile)) continue; // replied STOP
                    const phone = profile?.phone;
                    if (!phone) {
                        logger.warn(`Funnel nurture: lead ${lead._id} has no phone — skipping`);
                        continue;
                    }
                    const name = (profile?.first_name || '').trim() || 'there';

                    // Stages 2 and 3 carry an offer; stage 1 just links her plan.
                    let discountToken: string | null = null;
                    if (stage.discountPercent > 0) {
                        discountToken = generateDiscountToken();
                    }
                    const link = funnelLink(lead.funnel_slug, discountToken);

                    /**
                     * Stage 1 carries the funnel's demo video. It is sent as an
                     * EXPIRING per-recipient link, the same way funnelDemo does,
                     * because demo_video_url is deliberately never handed out raw
                     * — see the field's comment on funnel.model.
                     */
                    let videoLink: string | null = null;
                    if (stage.key === 'stage1' && chosen.copy === 'legacy') {
                        if (!funnel.demo_video_url) {
                            logger.warn(`Funnel nurture: funnel "${lead.funnel_slug}" has no demo_video_url — stage1 skipped for lead ${lead._id}`);
                            continue;
                        }
                        const mintedVideo = await mintForRecipients([phone], funnel.demo_video_url);
                        videoLink = mintedVideo.get(phone)?.url ?? null;
                        if (!videoLink) {
                            // Fails open to "no link", and we would rather send
                            // nothing than the raw webinar URL.
                            logger.warn(`Funnel nurture: could not mint a video link for lead ${lead._id} — stage1 skipped (check LINK_EXPIRY_ENABLED / LINK_BASE_URL)`);
                            continue;
                        }
                    }

                    const bodyValues = chosen.copy === 'pack'
                        ? packBodyValues(stage, name, link, funnel.offer?.recurring_amount, interval)
                        : bodyValuesForStage(stage, lead, name, link, videoLink);
                    if (!bodyValues) {
                        logger.warn(`Funnel nurture: lead ${lead._id} cannot fill ${stage.key} (missing week or monthly price) — skipping`);
                        continue;
                    }

                    // Persist the offer BEFORE sending. If the send succeeds and
                    // the write had not happened, she would hold a link whose
                    // discount does not exist — strictly worse than a token that
                    // is live slightly early.
                    if (discountToken) {
                        await FunnelLead.updateOne(
                            { _id: lead._id },
                            {
                                $set: {
                                    discount_token: discountToken,
                                    discount_percent: stage.discountPercent,
                                    discount_expires_at: offerExpiresAt(now, chosen.copy)
                                }
                            }
                        );
                    }

                    const result = await sendMsg91WaTemplate(phone, chosen.name, { bodyValues });

                    if (result.success) {
                        await FunnelLead.updateOne(
                            { _id: lead._id },
                            {
                                $addToSet: { nurture_sent: stage.key },
                                // Spacing for the NEXT stage is measured from here.
                                $set: { nurture_last_sent_at: now }
                            }
                        );
                        sentCount++;
                        logger.info(`Funnel nurture ${stage.key} sent to ${phone} (lead ${lead._id}${discountToken ? `, ${stage.discountPercent}% off` : ''})`);
                    } else {
                        // Not marked as sent, so the next tick retries it.
                        logger.error(`Funnel nurture ${stage.key} FAILED for ${phone}: ${result.message} — will retry`);
                    }
                } catch (error: any) {
                    logger.error(`Error processing funnel nurture for lead ${lead?._id}: ${error.message}`);
                }
            }

            if (sentCount > 0) {
                logger.info(`Funnel nurture: ${sentCount} message(s) sent this run`);
            }
        } catch (error: any) {
            logger.error(`Error in funnel nurture checkAndSend: ${error.message}`);
        }
    }
}

export default FunnelNurtureAutomationService;
