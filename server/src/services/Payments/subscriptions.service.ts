import Razorpay from "razorpay";
import crypto from "crypto";
import mongoose from "mongoose";
import { env, razorpayConfig } from "@/config/configurations";
import Course from "@/models/Courses/course.model";
import Funnel from "@/models/Funnel/funnel.model";
import RazorpayPlan from "@/models/Payments/razorpay_plan.model";
import SubscriptionsRepository from "@/repository/Payments/subscriptions.repository";
import RazorpaySubscription from "@/models/Payments/subscription.model";
import Payment from "@/models/Payments/payments.model";
import Profile from "@/models/Profile/profile.model";
import { resolveNurtureDiscount } from '@/services/Funnel/nurtureDiscount';
import { findPaidTrialWeek, reactivationFirstDebitAt } from '@/services/Payments/trialWeek';
import { mandateDurationFor, weeklyMandateDuration } from '@/services/Payments/mandateDuration';
import { BillingInterval, normalizeBillingInterval, perPeriod, periodAdjective } from '@/services/Payments/billingInterval';
import logger from "@/utils/logger";
import serviceResponse from "@/utils/serviceResponse";
import { resolveRecurringPaise } from "@/services/Funnel/funnelGenerator.service";

/**
 * UPI Autopay subscriptions.
 *
 * The commercial shape is "₹99 for the first week, then the course's monthly
 * price from day 8". That maps onto ONE Razorpay Subscription:
 *
 *   start_at = now + first_period_days   ->  the recurring cycle begins on day 8
 *   addons   = [{ ₹99 }]                 ->  charged at mandate authorisation
 *
 * With a future start_at and no upfront amount Razorpay charges ₹5 at
 * authorisation and refunds it; with an upfront amount it charges exactly that
 * amount instead. So the upfront addon is what makes the offer work, and it is
 * the assumption to verify first in test mode.
 *
 * Choosing Subscriptions (rather than tokens + our own scheduler) means Razorpay
 * owns the recurring schedule, the T+0..T+3 retry ladder, invoicing and the
 * pre-debit notification chain. We own one create call, the webhook handlers,
 * and a reconciliation job.
 */

export interface CreateSubscriptionInput {
    course_id: string;
    funnel_slug?: string;
    funnel_id?: string;
    offer_key?: string;
    batch_option_id?: string;
    /** Where the purchase is made; the website unless said otherwise. */
    channel?: 'website' | 'whatsapp';
    answers?: Record<string, unknown>;
    /**
     * Nurture offer id from the follow-up link (?d=...). An IDENTIFIER ONLY —
     * the percent and the deadline are read from the lead it belongs to, so a
     * forwarded or hand-edited link cannot buy a better price.
     */
    discount_token?: string;
}

interface ResolvedOffer {
    course: any;
    funnel: any | null;
    /**
     * The first-period charge for THIS purchase. Never discounted — the nurture
     * offer is on the monthly — but zero for someone who has already bought the
     * trial week for this course. See `findPaidTrialWeek`.
     */
    upfrontPaise: number;
    /** True when the trial week was already paid, so nothing is due today. */
    trialAlreadyPaid: boolean;
    /**
     * When the first recurring debit was originally scheduled, for a returning
     * trial-payer. Null for a first-time buyer.
     */
    priorFirstDebitAt: Date | null;
    /** 0 when no offer applied. Kept for display and for the audit trail. */
    discountPercent: number;
    /** Undiscounted monthly price, so a struck-through figure is possible. */
    listRecurringPaise: number;
    firstPeriodDays: number;
    recurringPaise: number;
    /** How often recurringPaise is debited. Missing on older funnels = monthly. */
    recurringInterval: BillingInterval;
    mandateMaxPaise: number;
    totalCount: number;
    authWindowMinutes: number;
    graceDays: number;
    planCode: string;
    upfrontLabel: string;
    batchId: string | null;
}

class SubscriptionsService {
    private razorpay = new Razorpay(razorpayConfig);
    // Shares the webhook handlers, so a status-poll repair takes exactly the
    // same path a real subscription.authenticated event would.
    private repository = new SubscriptionsRepository();

    /**
     * Resolves the offer authoritatively from the database.
     *
     * The client sends no amounts at all — not even to be checked — so there is
     * nothing to tamper with. Everything the checkout displays comes back from
     * here.
     */
    private loadOffer = async (input: CreateSubscriptionInput, buyerId?: string): Promise<
        { ok: true; offer: ResolvedOffer } | { ok: false; status: number; code: string; message: string }
    > => {
        const funnel = input.funnel_id
            ? await Funnel.findById(input.funnel_id)
            : input.funnel_slug
                ? await Funnel.findOne({ slug: input.funnel_slug })
                : null;

        if (funnel) {
            const allowedCourseIds = new Set<string>([
                String(funnel.course_id),
                ...((funnel.language_options ?? []) as any[]).map((option) => String(option.course_id))
            ]);
            if (!allowedCourseIds.has(String(input.course_id))) {
                logger.error(`Subscription refused: course ${input.course_id} is not allowed for funnel ${funnel.slug}`);
                return {
                    ok: false, status: 400, code: 'COURSE_NOT_ALLOWED_FOR_FUNNEL',
                    message: "This course is not available from this page. Please refresh and try again."
                };
            }
        }

        const course = await Course.findById(input.course_id).select(
            "_id title price recurring_price_id is_published"
        ).lean();

        if (!course) {
            return { ok: false, status: 404, code: 'COURSE_NOT_FOUND', message: "Course not found" };
        }

        const funnelOffer = funnel?.offer;

        const recurring = resolveRecurringPaise(
            course as any,
            funnelOffer?.recurring_amount ?? null
        );

        if (!recurring.ok) {
            // Refuse rather than invent a price for a page that takes money.
            logger.error(`Subscription refused for course ${input.course_id}: ${recurring.code}`);
            return {
                ok: false, status: 409, code: recurring.code,
                message: "This plan is being updated. Please message us and we will sort it out."
            };
        }

        const batchId = (() => {
            if (!funnelOffer || !input.batch_option_id) return null;
            const languageOption = ((funnel?.language_options ?? []) as any[])
                .find((option) => String(option.course_id) === String(input.course_id));
            const options = languageOption?.batch_options?.length
                ? languageOption.batch_options
                : funnel?.content?.batch_options;
            const option = options?.find((b: any) => b.id === input.batch_option_id);
            return option?.batch_id ? String(option.batch_id) : null;
        })();

        const listUpfrontPaise = funnelOffer?.first_period_amount ?? env.funnelFirstPeriodAmountPaise;

        /**
         * The trial week is charged once per student per course, ever.
         *
         * Keyed off the BUYER rather than off the win-back token on purpose: it
         * is a rule about the trial week, not about a campaign. Someone who
         * cancelled and finds her way back without a follow-up link must not be
         * charged twice either.
         */
        const paidTrial = await findPaidTrialWeek(buyerId, course._id);
        const trialAlreadyPaid = Boolean(paidTrial);
        if (trialAlreadyPaid) {
            logger.info(
                `Trial week already paid by ${buyerId} for course ${course._id} — ` +
                `nothing due today, first debit stays on the original schedule`
            );
        }

        const recurringInterval = normalizeBillingInterval(funnelOffer?.recurring_interval);

        /**
         * The nurture offer discounts the RECURRING price, not the first-period
         * amount — the ₹99 trial week is charged in full either way.
         *
         * Note what that means commercially: recurringPaise becomes the Razorpay
         * Plan, and the mandate runs for every cycle of it. So this is not an
         * introductory price, it is the price she pays every week/month for the
         * life of the mandate. Weekly prices are rounded down to whole rupees
         * (₹99 → ₹89 / ₹79) so the weekly debit is a clean number.
         */
        const discount = await resolveNurtureDiscount(
            input.discount_token, buyerId, recurring.paise,
            { wholeRupees: recurringInterval === 'weekly' }
        );
        if (discount) {
            logger.info(
                `Nurture discount applied to the ${recurringInterval} price: ${discount.percent}% off ` +
                `${recurring.paise} -> ${discount.discountedPaise} paise${perPeriod(recurringInterval)} ` +
                `(lead ${discount.leadId})`
            );
        }

        return {
            ok: true,
            offer: {
                course,
                funnel,
                upfrontPaise: trialAlreadyPaid ? 0 : listUpfrontPaise,
                trialAlreadyPaid,
                priorFirstDebitAt: (paidTrial as any)?.start_at ?? null,
                discountPercent: discount?.percent ?? 0,
                listRecurringPaise: recurring.paise,
                firstPeriodDays: funnelOffer?.first_period_days ?? env.funnelFirstPeriodDays,
                recurringPaise: discount?.discountedPaise ?? recurring.paise,
                recurringInterval,
                mandateMaxPaise: funnelOffer?.mandate_max_amount ?? env.funnelMandateMaxPaise,
                totalCount: funnelOffer?.total_count ?? 120,
                authWindowMinutes: funnelOffer?.auth_window_minutes ?? 30,
                graceDays: funnelOffer?.grace_days ?? env.funnelGraceDays,
                planCode: funnelOffer?.plan_code ?? 'p101_week1',
                upfrontLabel: funnelOffer?.first_period_label
                    ? `${course.title} — first period`
                    : `${course.title} — first period`,
                batchId
            }
        };
    };

    /**
     * Get-or-create a Razorpay Plan for a price point.
     *
     * Plans are immutable, so this is a cache rather than an optimisation: one
     * per checkout would accumulate thousands of identical plans. The period is
     * part of the key, so ₹99 weekly and a hypothetical ₹99 monthly never share.
     */
    private getOrCreatePlan = async (
        amountPaise: number, interval: BillingInterval, courseTitle: string, courseId: string
    ) => {
        const period = normalizeBillingInterval(interval);
        const key = { amount_paise: amountPaise, currency: "INR", period, interval: 1 };

        const cached = await RazorpayPlan.findOne(key);
        if (cached) return cached.razorpay_plan_id;

        const plan = await this.razorpay.plans.create({
            period,
            interval: 1,
            item: {
                name: `${courseTitle} — ${periodAdjective(period)}`.slice(0, 120),
                amount: amountPaise,
                currency: "INR"
            },
            notes: { course_id: String(courseId) }
        } as any);

        try {
            await RazorpayPlan.create({
                ...key,
                razorpay_plan_id: plan.id,
                item_name: `${courseTitle} — ${periodAdjective(period)}`,
                course_id: courseId
            });
        } catch (error: any) {
            // Two concurrent callers can both miss the cache; whoever loses the
            // unique index just re-reads.
            if (error?.code === 11000) {
                const raced = await RazorpayPlan.findOne(key);
                if (raced) return raced.razorpay_plan_id;
            }
            logger.error(`Razorpay plan cache write failed: ${error?.message ?? error}`);
        }

        return plan.id;
    };

    /**
     * Creates the mandate.
     *
     * The ordering below is the whole safety story, so read it before changing
     * it: the LOCAL row is inserted before Razorpay is called, so the partial
     * unique index on {student_id, course_id} rejects a double-tap BEFORE a
     * second Razorpay subscription can exist. The reverse order would let both
     * taps reach Razorpay, and the customer could authorise two mandates and be
     * debited twice every month.
     */
    createFunnelSubscription = async (userId: string, input: CreateSubscriptionInput) => {
        const loaded = await this.loadOffer(input, userId);
        if (!loaded.ok) {
            return new serviceResponse<{ code: string }>(false, loaded.status, loaded.message, { code: loaded.code });
        }
        const offer = loaded.offer;

        const profile = await Profile.findById(userId).select("_id first_name last_name email phone due_date");
        if (!profile) {
            return new serviceResponse<null>(false, 404, "Profile not found", null);
        }

        // Reuse an in-flight mandate rather than minting a second one.
        const existing = await RazorpaySubscription.findOne({
            student_id: profile._id,
            course_id: offer.course._id,
            state: { $in: ['created', 'authenticated', 'active', 'pending', 'paused'] }
        });

        if (existing) {
            // A refresh or double-tap on a still-open authorisation window gets
            // the SAME subscription back, so she does not end up with two.
            if (existing.state === 'created' && existing.expire_by && existing.expire_by > new Date()) {
                return new serviceResponse(true, 200, "Subscription ready", this.toCheckoutPayload(existing, offer, profile));
            }
            return new serviceResponse<{ code: string; localSubscriptionId: string }>(
                false, 409, "You already have an active plan for this course.",
                { code: 'ALREADY_SUBSCRIBED', localSubscriptionId: String(existing._id) }
            );
        }

        const planId = await this.getOrCreatePlan(
            offer.recurringPaise, offer.recurringInterval, offer.course.title, String(offer.course._id)
        );

        /**
         * When the recurring cycle begins.
         *
         * First-time buyer: today + the first-period days she is paying for.
         *
         * Returning trial-payer: she is NOT buying another week, so starting a
         * fresh first period would hand her a second one free. The debit
         * instead lands where it was originally scheduled — which, while she is
         * still inside her paid week, means her billing simply resumes on the
         * day the disclosure already promised.
         *
         * Floored at a minimum lead time because that original date may be in
         * the past (she came back after the week lapsed) and because UPI Autopay
         * requires a pre-debit notification before the first charge; a start_at
         * minutes away would be rejected or would fail to debit.
         */
        const startAt = offer.trialAlreadyPaid
            ? reactivationFirstDebitAt(offer.priorFirstDebitAt, env.funnelReactivationMinLeadDays)
            : (() => {
                const d = new Date();
                d.setDate(d.getDate() + offer.firstPeriodDays);
                return d;
            })();
        const expireBy = new Date(Date.now() + offer.authWindowMinutes * 60 * 1000);

        /**
         * Size the mandate to her pregnancy rather than authorising ten years.
         *
         * Computed here rather than in loadOffer because it needs BOTH the
         * profile (for the due date) and the final start_at — which differs for
         * a returning trial-payer, whose first debit lands on the original
         * schedule rather than a fresh first period.
         */
        const duration = offer.recurringInterval === 'weekly'
            // "Every week until cancelled": one long fixed cap for everybody.
            ? weeklyMandateDuration(env.funnelWeeklyMandateCycles)
            : mandateDurationFor({
                dueDate: (profile as any).due_date ?? null,
                startAt,
                bufferMonths: env.funnelMandateBufferMonths,
                minCycles: env.funnelMandateMinCycles,
                // Deliberately NOT offer.totalCount (120): no due date means we
                // cannot size the mandate, and a decade is the outcome this was
                // built to avoid. A year is the safe middle.
                fallbackCycles: env.funnelMandateFallbackCycles
            });
        logger.info(
            `Mandate length for ${userId}: ${duration.totalCount} ${offer.recurringInterval} cycle(s) [${duration.reason}] ` +
            `(due ${(profile as any).due_date ? new Date((profile as any).due_date).toISOString().slice(0, 10) : 'unknown'}, ` +
            `first debit ${startAt.toISOString().slice(0, 10)})`
        );

        // Placeholder id so the unique index can fire before we spend a Razorpay
        // subscription. Replaced immediately after the API call.
        const placeholder = `pending_${new mongoose.Types.ObjectId().toString()}`;

        let local;
        try {
            local = await RazorpaySubscription.create({
                student_id: profile._id,
                user_id: String(profile._id),
                course_id: offer.course._id,
                funnel_id: offer.funnel?._id ?? null,
                channel: input.channel === 'whatsapp' ? 'whatsapp' : 'website',
                offer_key: input.offer_key ?? offer.planCode,
                razorpay_subscription_id: placeholder,
                razorpay_plan_id: planId,
                upfront_amount_paise: offer.upfrontPaise,
                recurring_amount_paise: offer.recurringPaise,
                billing_interval: offer.recurringInterval,
                mandate_max_paise: offer.mandateMaxPaise,
                total_count: duration.totalCount,
                state: 'created',
                start_at: startAt,
                expire_by: expireBy,
                batch_id: offer.batchId
            });
        } catch (error: any) {
            if (error?.code === 11000) {
                // Lost the race; the winner's row is the one to use.
                const winner = await RazorpaySubscription.findOne({
                    student_id: profile._id,
                    course_id: offer.course._id,
                    state: { $in: ['created', 'authenticated', 'active', 'pending', 'paused'] }
                });
                if (winner) {
                    return new serviceResponse(true, 200, "Subscription ready", this.toCheckoutPayload(winner, offer, profile));
                }
            }
            logger.error(`Local subscription row could not be created: ${error?.message ?? error}`);
            return new serviceResponse<null>(false, 500, "Could not start the payment", null);
        }

        let sub: any;
        try {
            sub = await this.razorpay.subscriptions.create({
                plan_id: planId,
                total_count: duration.totalCount,
                quantity: 1,
                // Leave Razorpay's own customer comms on: they are the belt to
                // our WhatsApp braces, and must not depend on MSG91 being up.
                customer_notify: 1,
                start_at: Math.floor(startAt.getTime() / 1000),
                // Abandoned checkouts die rather than lingering as authorisable
                // rows that could be approved days later at a price we changed.
                expire_by: Math.floor(expireBy.getTime() / 1000),
                addons: offer.upfrontPaise > 0
                    ? [{ item: { name: offer.upfrontLabel.slice(0, 120), amount: offer.upfrontPaise, currency: "INR" } }]
                    : undefined,
                notes: {
                    // Disaster-recovery breadcrumbs. Our own row is the primary
                    // lookup; these let a webhook rebuild it if that row is lost.
                    kind: 'funnel_subscription',
                    user_id: String(profile._id),
                    student_id: String(profile._id),
                    course_id: String(offer.course._id),
                    funnel_id: String(offer.funnel?._id ?? ''),
                    offer_key: String(input.offer_key ?? offer.planCode),
                    local_subscription_id: String(local._id),
                    batch_id: String(offer.batchId ?? ''),
                    // Shown on the Razorpay dashboard: website or WhatsApp purchase.
                    channel: input.channel === 'whatsapp' ? 'whatsapp' : 'website',
                    billing_interval: offer.recurringInterval

                }
            } as any);
        } catch (error: any) {
            // Nothing exists upstream, so the placeholder row is pure noise.
            await RazorpaySubscription.deleteOne({ _id: local._id });
            logger.error(`Razorpay subscription create failed: ${error?.message ?? error}`);
            return new serviceResponse<null>(false, 502, "Payment provider could not start the mandate", null);
        }

        try {
            await RazorpaySubscription.updateOne({ _id: local._id }, {
                $set: {
                    razorpay_subscription_id: sub.id,
                    razorpay_status: sub.status,
                    short_url: sub.short_url ?? null,
                    total_count: sub.total_count ?? offer.totalCount,
                    remaining_count: Number(sub.remaining_count ?? 0),
                    charge_at: sub.charge_at ? new Date(sub.charge_at * 1000) : null,
                    notes_snapshot: sub.notes ?? {}
                }
            });
        } catch (error: any) {
            // A live subscription now exists at Razorpay that our row does not
            // name. Reconciliation finds it via notes.local_subscription_id.
            logger.error(
                `ORPHANED RAZORPAY SUBSCRIPTION ${sub.id}: local row ${local._id} could not be bound ` +
                `(${error?.message ?? error}). Reconciliation will repair it.`
            );
        }

        const refreshed = await RazorpaySubscription.findById(local._id);
        return new serviceResponse(true, 201, "Subscription ready", this.toCheckoutPayload(refreshed!, offer, profile));
    };

    private toCheckoutPayload = (sub: any, offer: ResolvedOffer, profile: any) => ({
        keyId: env.razorpayKeyId,
        subscriptionId: sub.razorpay_subscription_id,
        localSubscriptionId: String(sub._id),
        upfrontAmountPaise: sub.upfront_amount_paise,
        recurringAmountPaise: sub.recurring_amount_paise,
        recurringInterval: normalizeBillingInterval(sub.billing_interval),
        mandateMaxPaise: sub.mandate_max_paise,
        currency: sub.currency ?? "INR",
        firstDebitOn: sub.start_at ? new Date(sub.start_at).toISOString().slice(0, 10) : null,
        firstPeriodDays: offer.firstPeriodDays,
        prefill: {
            name: [profile.first_name, profile.last_name].filter(Boolean).join(" "),
            email: profile.email,
            contact: String(profile.phone ?? "").replace(/\D/g, "")
        }
    });

    /**
     * Client-return signature check.
     *
     * NOTE the string order: subscriptions sign `payment_id|subscription_id`,
     * which is the REVERSE of the order used for one-time orders. Reusing the
     * order verifier here would fail every single mandate authorisation with a
     * generic "verification failed".
     */
    verifySubscriptionSignature = (paymentId: string, subscriptionId: string, signature: string): boolean => {
        const secret = env.razorpayKeySecret;
        if (!secret || !paymentId || !subscriptionId || !signature) return false;

        const expected = crypto.createHmac("sha256", secret)
            .update(`${paymentId}|${subscriptionId}`)
            .digest("hex");

        const a = Buffer.from(expected, "hex");
        const b = Buffer.from(signature, "hex");
        return a.length === b.length && crypto.timingSafeEqual(a, b);
    };

    /**
     * Status for the 'paying' screen to poll.
     *
     * Reads OUR state, which the webhook populates, so it is correct regardless
     * of what the browser did after handing off to the UPI app.
     */
    /** How stale a still-`created` mandate may be before the poll asks Razorpay. */
    private static readonly LIVE_SYNC_AFTER_MS = 4000;

    getStatus = async (localId: string, userId: string) => {
        const sub = await RazorpaySubscription.findOne({ _id: localId, student_id: userId });
        if (!sub) {
            // Scoped by owner in the same query, so this doubles as the authz
            // check: another customer's mandate is simply not found.
            return new serviceResponse<null>(false, 404, "Subscription not found", null);
        }

        /**
         * Still `created` means no webhook has arrived. Ask Razorpay directly
         * rather than waiting for one.
         *
         * The webhook is the fast path, not the only path. It can be delayed,
         * dropped, or — on a developer machine — impossible, because Razorpay
         * cannot reach localhost at all. Without this the 'paying' screen spins
         * forever after a perfectly good payment, and in production a customer
         * who has paid waits on someone else's infrastructure.
         *
         * Bounded by LIVE_SYNC_AFTER_MS against last_synced_at so a 2-second
         * poll loop cannot turn into a Razorpay API flood: at most one fetch
         * per subscription per window, and only while nothing has confirmed it.
         */
        if (sub.state === 'created' && sub.razorpay_subscription_id) {
            const lastSynced = sub.last_synced_at ? new Date(sub.last_synced_at).getTime() : 0;
            if (Date.now() - lastSynced > SubscriptionsService.LIVE_SYNC_AFTER_MS) {
                try {
                    const remote: any = await this.razorpay.subscriptions.fetch(sub.razorpay_subscription_id);
                    this.repository.mirrorEntity(sub, remote);
                    sub.last_synced_at = new Date();
                    await sub.save();

                    // Same self-heal reconciliation does: the upfront cleared, so
                    // the enrollment must exist even though no webhook said so.
                    if (['authenticated', 'active'].includes(sub.state) && !sub.enrollment_id) {
                        await this.repository.handleAuthenticated(
                            sub,
                            { payload: { subscription: { entity: remote } } },
                            `status-poll:${sub._id}:${Date.now()}`
                        );
                    }
                } catch (error: any) {
                    // Never fail the poll on this: the local state is still a
                    // truthful answer, and the retry cron remains the backstop.
                    logger.error(`Status poll live-sync failed for ${sub.razorpay_subscription_id}: ${error?.message ?? error}`);
                }
            }
        }

        const upfrontPayment = await Payment.findOne({
            razorpay_subscription_id: sub.razorpay_subscription_id,
            payment_kind: 'subscription_upfront',
            status: 'completed',
        }).select('razorpay_payment_id').lean();

        return new serviceResponse(true, 200, "ok", {
            state: sub.state,
            enrollmentId: sub.enrollment_id ? String(sub.enrollment_id) : null,
            upfrontCaptured: ['authenticated', 'active', 'pending', 'halted', 'cancelled', 'completed'].includes(sub.state),
            recurringAmountPaise: sub.recurring_amount_paise,
            recurringInterval: normalizeBillingInterval((sub as any).billing_interval),
            firstDebitOn: sub.start_at ? new Date(sub.start_at).toISOString().slice(0, 10) : null,
            failureReason: sub.last_failure_description ?? null,
            paymentId: upfrontPayment?.razorpay_payment_id ?? null,
            upfrontAmountPaise: sub.upfront_amount_paise,
            // The ₹99 conversion's event id, shared by the browser pixel and
            // the server so Meta keeps one copy (see funnelConversions).
            razorpaySubscriptionId: sub.razorpay_subscription_id,
            // The upfront cleared but the enrollment write did not: she has paid
            // and must be told access is being set up, not that it failed.
            manualReview: sub.state === 'authenticated' && !sub.enrollment_id
        });
    };

    /**
     * Breadcrumb from the browser: it just fired the ₹99 Google Ads conversion
     * and/or Meta pixel Purchase for this mandate. Write-once and owner-scoped
     * in the same query, so a replay or another user's id is a silent no-op.
     * Never fails the caller: this is diagnostics, not money.
     */
    markBrowserTracked = async (
        localId: string,
        userId: string,
        input: { source?: unknown; gtag?: unknown; fbq?: unknown }
    ) => {
        const source = input.source === 'handler' || input.source === 'poll' ? input.source : null;
        if (!source || !mongoose.isValidObjectId(localId)) {
            return new serviceResponse<null>(true, 204, "ignored", null);
        }
        await RazorpaySubscription.updateOne(
            { _id: localId, student_id: userId, browser_conversion_at: null },
            {
                $set: {
                    browser_conversion_at: new Date(),
                    browser_conversion_source: source,
                    browser_conversion_tags: { gtag: input.gtag === true, fbq: input.fbq === true }
                }
            }
        );
        return new serviceResponse<null>(true, 204, "ok", null);
    };

    /** The student's own mandate, for the "Your plan" card. */
    getMine = async (userId: string) => {
        const subs = await RazorpaySubscription.find({ student_id: userId })
            .select("_id course_id state recurring_amount_paise charge_at current_end paid_count payment_method upi_vpa_masked last_failure_description cancel_at_cycle_end createdAt")
            .populate({ path: "course_id", select: "_id title" })
            .sort({ createdAt: -1 })
            .lean();
        return new serviceResponse(true, 200, "ok", { subscriptions: subs });
    };

    /**
     * Cancels a mandate.
     *
     * Defaults to end-of-cycle because the funnel copy promises she keeps what
     * she paid for. Cancellation is terminal at Razorpay — a cancelled
     * subscription cannot be restarted — so any "resume" affordance has to
     * create a new one, and the UI should say "restart", not "resume".
     */
    cancel = async (localId: string, userId: string, atCycleEnd = true) => {
        const sub = await RazorpaySubscription.findOne({ _id: localId, student_id: userId });
        if (!sub) return new serviceResponse<null>(false, 404, "Subscription not found", null);

        if (['cancelled', 'completed', 'expired'].includes(sub.state)) {
            return new serviceResponse(true, 200, "This plan is already cancelled", { state: sub.state });
        }

        try {
            await this.razorpay.subscriptions.cancel(sub.razorpay_subscription_id, atCycleEnd);
        } catch (error: any) {
            logger.error(`Razorpay cancel failed for ${sub.razorpay_subscription_id}: ${error?.message ?? error}`);
            return new serviceResponse<null>(false, 502, "Could not cancel with the payment provider", null);
        }

        await RazorpaySubscription.updateOne({ _id: sub._id }, {
            $set: {
                cancel_reason: 'student_ui',
                cancel_at_cycle_end: atCycleEnd,
                // The decision happened NOW, whichever kind of cancellation
                // this is. At cycle end the state does not change for days, so
                // this is the only record of when she actually left — and the
                // win-back sequence is timed from it.
                cancel_requested_at: new Date(),
                // At cycle end the mandate stays live until it lapses, so the
                // state only changes now for an immediate cancellation.
                ...(atCycleEnd ? {} : { state: 'cancelled', cancelled_at: new Date() })
            }
        });

        // expire_date is deliberately untouched: she keeps the cycle she paid for.
        return new serviceResponse(true, 200,
            atCycleEnd ? "Your plan will stop at the end of this cycle" : "Your plan has been cancelled",
            { state: atCycleEnd ? sub.state : 'cancelled' });
    };
}

export default SubscriptionsService;
