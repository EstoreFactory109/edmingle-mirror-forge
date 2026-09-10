import { env } from "@/config/configurations";
import logger from "@/utils/logger";
import serviceResponse from "@/utils/serviceResponse";
import Funnel from "@/models/Funnel/funnel.model";
import Profile from "@/models/Profile/profile.model";
import { sendMsg91WaTemplate } from "@/services/Msg91/sendMsg91Otp.service";
import mintForRecipients from "@/services/WebinarLink/webinarLink.service";

/**
 * The free demo class offered by the funnel's exit-intent popup.
 *
 * Sends ONE WhatsApp template carrying two url buttons:
 *
 *   button_1  <LINK_BASE_URL>/r/{{1}}   the demo, as a per-recipient expiring
 *                                       link (3 clicks / 48h) so a forwarded
 *                                       link dies quickly
 *   button_2  <LINK_BASE_URL>/f/{{1}}   "<slug>/plan" — back to their own plan
 *                                       page, already signed in. Permanent on
 *                                       purpose: it is the link that closes the
 *                                       sale, so expiring it would defeat the
 *                                       whole message.
 *
 * Why the demo link is minted but the plan link is not: the demo is paid
 * content that must not spread, while the plan page is a marketing page that
 * only shows an offer and is auth-gated for anything beyond it.
 */

/**
 * Paise -> "₹99". Mirrors the client's formatINR so the amount in the message
 * reads exactly as it does on the page the visitor just left.
 */
function formatINR(paise: number): string {
    return `₹${Math.round((paise || 0) / 100).toLocaleString('en-IN')}`;
}

/** The value sent for button_2, appended to the template's fixed `/f/` base. */
export function planButtonValue(slug: string): string {
    return `${slug}/plan`;
}

class FunnelDemoService {
    /**
     * Sends the demo to the logged-in visitor's WhatsApp number.
     *
     * Identified by _id from the token: nothing in the body says who the user
     * is or where the message goes, so this cannot be pointed at someone else.
     */
    requestDemo = async (userId: string, key: string) => {
        if (!env.msg91WaDemoTemplate) {
            logger.error("Demo request refused: MSG91_WA_DEMO_TEMPLATE is not set");
            return new serviceResponse<null>(false, 503, "The demo class is not available right now. Please message us.", null);
        }

        const funnel = await Funnel.findOne({
            status: 'published',
            $or: [{ slug: key }, { previous_slugs: key }, { share_token: key }]
        }).select("_id slug demo_video_url offer.first_period_amount");

        if (!funnel) return new serviceResponse<null>(false, 404, "Funnel not found", null);

        if (!funnel.demo_video_url) {
            logger.error(`Demo request for ${funnel.slug} but no demo_video_url is set on it`);
            return new serviceResponse<null>(false, 409, "No demo class is set up for this course yet. Please message us and we will send it.", null);
        }

        const profile = await Profile.findById(userId).select("_id first_name phone");
        if (!profile?.phone) return new serviceResponse<null>(false, 404, "Account not found", null);

        // Expiring per-recipient link for the demo.
        //
        // webinarLink.service fails OPEN (returns no entry) so its callers can
        // fall back to the raw link. This caller cannot: see below.
        const minted = await mintForRecipients([profile.phone], funnel.demo_video_url);
        const link = minted.get(profile.phone);

        /**
         * button_1 carries only the trailing segment, because a WhatsApp url
         * button is `<base>/{{1}}` with the base fixed at approval time.
         *
         * With a token the base is `<LINK_BASE_URL>/r/`, so the value is the
         * token. Without one there is nothing valid to put under that base —
         * the raw webinar URL lives on a different host — so the send is
         * refused rather than producing a broken button.
         */
        if (!link?.token) {
            logger.error(
                `Demo request for ${funnel.slug}: no expiring token minted, so button_1 would be broken. ` +
                `Check LINK_EXPIRY_ENABLED=true and LINK_BASE_URL.`
            );
            return new serviceResponse<null>(false, 503, "We could not prepare your demo link. Please message us.", null);
        }

        const sent = await sendMsg91WaTemplate(profile.phone, env.msg91WaDemoTemplate, {
            bodyValues: [
                profile.first_name || 'there',
                env.funnelDemoLengthLabel,
                formatINR(funnel.offer?.first_period_amount ?? 0)
            ],
            buttonValue: link.token,
            buttonValue2: planButtonValue(funnel.slug)
        });

        if (!sent?.success) {
            logger.error(`Demo class WhatsApp send failed for ${profile._id} on ${funnel.slug}`);
            return new serviceResponse<null>(false, 502, "We could not send it just now. Please try again in a moment.", null);
        }

        logger.info(`Demo class sent to ${profile._id} for funnel ${funnel.slug}`);
        return new serviceResponse<{ sent: true }>(true, 200, "Sent to your WhatsApp", { sent: true });
    };
}

export default FunnelDemoService;
