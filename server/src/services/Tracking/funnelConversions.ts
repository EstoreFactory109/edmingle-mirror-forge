import { Types } from "mongoose";
import FunnelLead from "@/models/Funnel/funnelLead.model";
import RazorpaySubscription from "@/models/Payments/subscription.model";
import Payment from "@/models/Payments/payments.model";
import Profile from "@/models/Profile/profile.model";
import logger from "@/utils/logger";
import { isMetaCapiConfigured, sendMetaConversion, type FunnelConversionInput } from "./metaCapi.service";

/**
 * The funnel's three conversions, each reported to Meta exactly once.
 *
 *   sign-up      a phone captured on the funnel        FunnelLead.capi_signup_sent_at
 *   demo paid    the ₹99 mandate authorised            Subscription.conversion_demo_sent_at
 *   first month  the first monthly debit succeeded     Subscription.conversion_first_month_sent_at
 *
 * Every send claims its stamp with a conditional update first, so the webhook,
 * the status poll and reconciliation racing on the same payment report it once;
 * a failed send releases the stamp and the retry sweep tries again while Meta
 * still accepts the event (7 days). Nothing is claimed while CAPI is not
 * configured, so switching it on later backfills the last week.
 *
 * Callers fire and forget: none of this may fail a registration or a webhook.
 */

/** Meta refuses events older than 7 days; stop a little short of that. */
export const CONVERSION_RETRY_WINDOW_MS = 6.5 * 24 * 60 * 60 * 1000;

/** Event id shared with the browser pixel for the ₹99, so Meta keeps one copy. */
export const demoPaidEventId = (razorpaySubscriptionId: string) => razorpaySubscriptionId;
export const firstMonthEventId = (razorpaySubscriptionId: string) => `${razorpaySubscriptionId}:1`;

interface SignupContext {
    clientIp?: string | null;
    userAgent?: string | null;
}

export async function trackFunnelSignup(leadId: string | Types.ObjectId, context: SignupContext = {}): Promise<void> {
    try {
        if (!isMetaCapiConfigured()) return;
        const lead: any = await FunnelLead.findOneAndUpdate(
            { _id: leadId, capi_signup_sent_at: null },
            { $set: { capi_signup_sent_at: new Date() } },
            { new: true }
        ).lean();
        if (!lead) return;

        const profile: any = await Profile.findById(lead.profile_id).select("phone").lean();
        const ok = await sendMetaConversion({
            kind: "signup",
            eventId: String(lead._id),
            phone: profile?.phone,
            externalId: String(lead.profile_id),
            funnelSlug: lead.funnel_slug,
            clientIp: context.clientIp,
            userAgent: context.userAgent || lead.user_agent,
            fbp: lead.fbp || null,
            fbc: lead.fbc || null,
            eventTime: lead.createdAt
        });
        if (!ok) await FunnelLead.updateOne({ _id: lead._id }, { $set: { capi_signup_sent_at: null } });
    } catch (error: any) {
        logger.error(`sign-up conversion failed for lead ${leadId}: ${error?.message ?? error}`);
    }
}

/** The person's most recent funnel visit: the click ids and cookies to match on. */
async function latestLead(studentId: unknown): Promise<any | null> {
    return FunnelLead.findOne({ profile_id: studentId })
        .sort({ createdAt: -1 })
        .select("funnel_slug fbp fbc user_agent")
        .lean();
}

async function subscriptionConversion(sub: any, kind: "demo_paid" | "first_month_paid", valuePaise: number, eventTime: Date)
    : Promise<FunnelConversionInput> {
    const [profile, lead]: any[] = await Promise.all([
        Profile.findById(sub.student_id).select("phone").lean(),
        latestLead(sub.student_id)
    ]);
    return {
        kind,
        eventId: kind === "demo_paid"
            ? demoPaidEventId(sub.razorpay_subscription_id)
            : firstMonthEventId(sub.razorpay_subscription_id),
        phone: profile?.phone,
        externalId: sub.razorpay_customer_id || String(sub.student_id),
        value: valuePaise / 100,
        currency: sub.currency || "INR",
        funnelSlug: lead?.funnel_slug,
        userAgent: lead?.user_agent || null,
        fbp: lead?.fbp || null,
        fbc: lead?.fbc || null,
        eventTime
    };
}

/**
 * The ₹99 went through. Only for funnel mandates that actually took an upfront
 * payment — a returning trial-payer re-subscribes with ₹0 upfront and is not a
 * new demo sale.
 */
export async function trackDemoPaid(subscriptionId: string | Types.ObjectId): Promise<void> {
    try {
        if (!isMetaCapiConfigured()) return;
        const sub: any = await RazorpaySubscription.findOneAndUpdate(
            {
                _id: subscriptionId,
                conversion_demo_sent_at: null,
                funnel_id: { $ne: null },
                authenticated_at: { $ne: null },
                upfront_amount_paise: { $gt: 0 }
            },
            { $set: { conversion_demo_sent_at: new Date() } },
            { new: true }
        ).lean();
        if (!sub) return;

        const ok = await sendMetaConversion(
            await subscriptionConversion(sub, "demo_paid", sub.upfront_amount_paise, sub.authenticated_at)
        );
        if (!ok) await RazorpaySubscription.updateOne({ _id: sub._id }, { $set: { conversion_demo_sent_at: null } });
    } catch (error: any) {
        logger.error(`demo-paid conversion failed for subscription ${subscriptionId}: ${error?.message ?? error}`);
    }
}

/**
 * The first monthly debit cleared. "First" is checked against the recorded
 * debits rather than assumed, so a mandate already several months in when this
 * shipped is never reported as a new first month.
 */
export async function trackFirstMonthPaid(subscriptionId: string | Types.ObjectId): Promise<void> {
    try {
        if (!isMetaCapiConfigured()) return;
        const current: any = await RazorpaySubscription.findById(subscriptionId)
            .select("razorpay_subscription_id funnel_id conversion_first_month_sent_at").lean();
        if (!current || !current.funnel_id || current.conversion_first_month_sent_at) return;

        const recurring: any[] = await Payment.find({
            razorpay_subscription_id: current.razorpay_subscription_id,
            payment_kind: { $in: ["subscription_recurring", "subscription_retry"] }
        }).select("amount createdAt").sort({ createdAt: 1 }).limit(2).lean();
        if (recurring.length !== 1) return;

        const sub: any = await RazorpaySubscription.findOneAndUpdate(
            { _id: subscriptionId, conversion_first_month_sent_at: null },
            { $set: { conversion_first_month_sent_at: new Date() } },
            { new: true }
        ).lean();
        if (!sub) return;

        const ok = await sendMetaConversion(await subscriptionConversion(
            sub, "first_month_paid", Math.round(Number(recurring[0].amount) * 100), recurring[0].createdAt
        ));
        if (!ok) await RazorpaySubscription.updateOne({ _id: sub._id }, { $set: { conversion_first_month_sent_at: null } });
    } catch (error: any) {
        logger.error(`first-month conversion failed for subscription ${subscriptionId}: ${error?.message ?? error}`);
    }
}

/**
 * Re-sends what has not reached Meta yet: failed sends, and anything that
 * happened while CAPI was switched off, back to Meta's 7-day limit.
 */
export async function retryPendingConversions(now: Date = new Date()): Promise<void> {
    if (!isMetaCapiConfigured()) return;
    const since = new Date(now.getTime() - CONVERSION_RETRY_WINDOW_MS);

    const leads = await FunnelLead.find({ capi_signup_sent_at: null, createdAt: { $gte: since } }).select("_id").lean();
    for (const lead of leads) await trackFunnelSignup(lead._id);

    const demo = await RazorpaySubscription.find({
        conversion_demo_sent_at: null,
        funnel_id: { $ne: null },
        authenticated_at: { $gte: since },
        upfront_amount_paise: { $gt: 0 }
    }).select("_id").lean();
    for (const sub of demo) await trackDemoPaid(sub._id);

    const firstMonth = await RazorpaySubscription.find({
        conversion_first_month_sent_at: null,
        funnel_id: { $ne: null },
        last_charge_at: { $gte: since }
    }).select("_id").lean();
    for (const sub of firstMonth) await trackFirstMonthPaid(sub._id);
}
