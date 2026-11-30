import FunnelLead from "@/models/Funnel/funnelLead.model";
import logger from "@/utils/logger";

/**
 * Turns a nurture offer token into an actual price reduction.
 *
 * This runs on the money path, so it is written to be boring and strict. The
 * link carries an IDENTIFIER and nothing else: the percent and the deadline are
 * read from the lead the token belongs to, never from the request. Editing
 * `?d=` in the URL therefore gets you someone else's offer at best, and that is
 * refused too — see the buyer check below.
 *
 * Every rejection returns null, which means "full price". A discount that fails
 * to apply costs a sale; a discount that applies when it should not costs money
 * on every order and is much harder to notice.
 */

/**
 * `percent` off `listPaise`, rounded DOWN to a whole rupee (in paise).
 * Shared by checkout and by the follow-up message that quotes the price, so
 * the ₹89 in the WhatsApp is exactly the ₹89 that is charged.
 */
export function discountedWholeRupeesPaise(listPaise: number, percent: number): number {
    return Math.max(0, Math.floor((listPaise * (100 - percent)) / 100 / 100) * 100);
}

export interface ResolvedNurtureDiscount {
    percent: number;
    /** Already-rounded amount to charge, in paise. */
    discountedPaise: number;
    leadId: string;
}

/**
 * @param token     the `?d=` value from the follow-up link
 * @param buyerId   the authenticated Profile placing the order
 * @param listPaise the undiscounted amount being discounted (the recurring price)
 * @param opts.wholeRupees round the result DOWN to a whole rupee. Used for
 *        weekly plans, where 10% off ₹99 would otherwise be debited as ₹89.10
 *        every single week; it becomes ₹89 (and 20% off, ₹79).
 */
export async function resolveNurtureDiscount(
    token: string | undefined | null,
    buyerId: string | undefined | null,
    listPaise: number,
    opts: { wholeRupees?: boolean } = {}
): Promise<ResolvedNurtureDiscount | null> {
    const clean = (token || '').trim();
    if (!clean) return null;
    if (!buyerId) return null; // Unauthenticated checkout never gets an offer.

    try {
        const lead: any = await FunnelLead.findOne({ discount_token: clean })
            .select('profile_id discount_percent discount_expires_at')
            .lean();

        if (!lead) {
            logger.warn(`Nurture discount refused: unknown token`);
            return null;
        }

        // The offer belongs to the person it was sent to. Without this, one
        // forwarded WhatsApp message would be a public discount code.
        if (String(lead.profile_id) !== String(buyerId)) {
            logger.warn(`Nurture discount refused: token does not belong to buyer ${buyerId}`);
            return null;
        }

        const percent = Number(lead.discount_percent);
        if (!Number.isFinite(percent) || percent <= 0 || percent >= 100) {
            logger.warn(`Nurture discount refused: percent out of range on lead ${lead._id}`);
            return null;
        }

        const expiresAt = lead.discount_expires_at ? new Date(lead.discount_expires_at) : null;
        if (!expiresAt || expiresAt.getTime() <= Date.now()) {
            // The copy said "valid the next 24 hours" / "expires tonight". This
            // is the line that makes that true rather than a figure of speech.
            return null;
        }

        // Round to whole paise, and never below zero. Math.round rather than
        // floor so a 10% reduction is the number a person would compute.
        const discountedPaise = Math.max(0, opts.wholeRupees
            ? discountedWholeRupeesPaise(listPaise, percent)
            : Math.round(listPaise * (100 - percent) / 100));

        return { percent, discountedPaise, leadId: String(lead._id) };
    } catch (error: any) {
        // A reporting-side failure must not take checkout down with it.
        logger.error(`Nurture discount lookup failed, charging full price: ${error?.message || error}`);
        return null;
    }
}

export default resolveNurtureDiscount;
