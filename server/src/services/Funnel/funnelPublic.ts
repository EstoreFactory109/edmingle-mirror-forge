import { IFunnel } from "@/Types/Models.Types";

const LEGACY_TRAINER_BIO =
    'Prenatal yoga educator and founder. 15 years teaching, more than 5,000 mothers supported. She takes the live sessions herself.';
const CURRENT_TRAINER_BIO =
    'Prenatal yoga educator and founder. 15 years teaching, more than 5,000 mothers supported. She takes the guided sessions herself.';

/**
 * Shapes a funnel document for the public endpoint.
 *
 * This is a positive mapper on purpose. `.select('-secret')` makes every future
 * field public by default and relies on whoever adds one remembering to exclude
 * it — which is how leaks happen six months later. Listing what goes OUT means a
 * new field is invisible until someone deliberately adds it here.
 *
 * The funnel document itself holds no rosters or Zoom URLs (see the projections
 * in funnelSource.repository), so this is the second layer rather than the only
 * one. What it mainly withholds is operational metadata that is nobody's
 * business on a marketing page: internal ids, traffic counters, sync state and
 * who created it.
 */

export interface PublicFunnelViewer {
    is_authenticated: boolean;
    first_name?: string;
    /** Set when the viewer already has an active enrollment for this course. */
    already_enrolled?: boolean;
    /**
     * Set when the viewer already bought the trial week for this course, so
     * nothing is due today and only the monthly plan is being started.
     *
     * Comes from the same helper the checkout uses, deliberately: if the page
     * worked this out separately it could advertise a price the payment sheet
     * then contradicts.
     */
    trial_already_paid?: boolean;
    /** ISO date of the first debit when reactivating. Set with the flag above. */
    trial_first_debit_on?: string;
}

export function toPublicFunnel(funnel: IFunnel, viewer: PublicFunnelViewer) {
    const offer = funnel.offer;

    return {
        slug: funnel.slug,
        template: funnel.template,
        // Needed by the checkout call, which must name a course and a funnel.
        course_id: String(funnel.course_id),
        funnel_id: String(funnel._id),
        /**
         * Whether a free demo can be requested — a boolean, never the URL.
         * The demo is delivered as a per-recipient expiring link, so putting
         * the raw webinar URL in a public payload would defeat that entirely.
         */
        has_demo: Boolean(funnel.demo_video_url),

        offer: {
            currency: offer.currency,
            first_period_amount: offer.first_period_amount,
            first_period_days: offer.first_period_days,
            first_period_label: offer.first_period_label,
            first_period_refundable: offer.first_period_refundable,
            recurring_amount: offer.recurring_amount,
            recurring_interval: offer.recurring_interval,
            mandate_max_amount: offer.mandate_max_amount,
            offer_label: offer.offer_label,
            disclosure: offer.disclosure,
            includes: offer.includes,
            order_rows: offer.order_rows,
            mandate_facts: offer.mandate_facts,
            cta_primary: offer.cta_primary,
            cta_sticky_title: offer.cta_sticky_title,
            cta_sticky_sub: offer.cta_sticky_sub,
            cta_sticky_button: offer.cta_sticky_button,
            footnote: offer.footnote,
            pay_footnote: offer.pay_footnote,
            consent_text: offer.consent_text,
            partner_bonus_text: offer.partner_bonus_text
            // Deliberately withheld: plan_code, razorpay_plan_id, total_count,
            // auth_window_minutes, grace_days, source_price_id. All of these are
            // server-side billing mechanics; the client sends no amounts and no
            // plan ids, so exposing them would only invite tampering attempts.
        },

        theme: {
            // Mongoose Map -> plain object for JSON. Values are already
            // allowlisted at the schema level, which matters because the client
            // renders these straight into an inline style attribute.
            vars: funnel.theme?.vars instanceof Map
                ? Object.fromEntries(funnel.theme.vars as unknown as Map<string, string>)
                : (funnel.theme?.vars ?? {})
        },
        branding: funnel.branding,
        language_options: (funnel.language_options ?? []).map((option: any) => ({
            id: option.id,
            label: option.label,
            course_id: String(option.course_id),
            batch_options: option.batch_options ?? []
        })),
        trainer: funnel.trainer
            ? {
                name: funnel.trainer.name,
                // Existing published funnels may still carry the pre-copy-change
                // value in MongoDB; normalize it at the public boundary.
                bio: funnel.trainer.bio === LEGACY_TRAINER_BIO
                    ? CURRENT_TRAINER_BIO
                    : funnel.trainer.bio,
                photo_url: funnel.trainer.photo_url,
                // Only the id: the raw watch URL is not needed to render an embed,
                // and parsing it client-side is exactly what we avoided.
                video_embed_id: funnel.trainer.video_embed_id,
                video_caption: funnel.trainer.video_caption
            }
            : null,
        content: funnel.content,
        viewer
    };
}

export type PublicFunnel = ReturnType<typeof toPublicFunnel>;
