import { env } from "@/config/configurations";
import serviceResponse from "@/utils/serviceResponse";
import logger from "@/utils/logger";
import { sendMsg91WaTemplate } from "@/services/Msg91/sendMsg91Otp.service";
import SendReminderService from "@/services/Whatsapp/sendReminder.service";

/**
 * WEBINAR reminder over WhatsApp.
 *
 * Mirrors SendReminderService (live/Zoom classes) but uses its own MSG91
 * template, in which the webinar link is a "Join Now" URL button instead of
 * being printed in the message body.
 *
 * A WhatsApp URL button is a FIXED base URL plus one appended variable — you
 * cannot pass a whole URL. So we send only the trailing segment as the button
 * value and let the template supply the rest:
 *
 *     https://event.webinarjam.com/k50r1k/register/6mnk54ag
 *     \___________ base (in the template) ________/\_ sent _/
 *
 * Because that base is frozen when the template is approved, a schedule whose
 * link lives under a DIFFERENT base needs a DIFFERENT template. That is what
 * `webinar_link_mode` selects:
 *
 *   'single'   -> webinar_link is the webinar itself (WebinarJam registration
 *                 URL)             -> MSG91_WA_WEBINAR_TEMPLATE
 *   'multiple' -> webinar_link is a page listing several webinars for the slot
 *                 (a third-party page we don't host)
 *                                  -> MSG91_WA_WEBINAR_MULTI_TEMPLATE
 *
 * Both templates must have NO body variables and exactly one dynamic URL button
 * of the form <base>/{{1}}.
 *
 * If a link doesn't sit under its mode's base (a different webinar platform, a
 * changed account, a page moved elsewhere), the trailing segment would produce a
 * broken button — so we fall back to the live-class template, which puts the full
 * link inline in the body. The student still gets a working link.
 *
 * Live/Zoom class reminders are otherwise untouched — they always go through
 * SendReminderService with the link inline.
 */

export type WebinarLinkMode = 'single' | 'multiple';

/** Button base URL configured for a mode, normalised (no trailing slashes). */
function buttonBaseFor(mode: WebinarLinkMode): string {
    const base = mode === 'multiple'
        ? env.msg91WaWebinarMultiButtonBaseUrl
        : env.msg91WaWebinarButtonBaseUrl;
    return (base || "").trim().replace(/\/+$/, "");
}

/** MSG91 template name configured for a mode. */
function templateFor(mode: WebinarLinkMode): string | undefined {
    return mode === 'multiple' ? env.msg91WaWebinarMultiTemplate : env.msg91WaWebinarTemplate;
}

/**
 * The part of `webinarLink` that goes into the button variable, or null if the
 * link doesn't sit under the base configured for `mode`.
 */
export function webinarButtonSuffix(webinarLink: string, mode: WebinarLinkMode = 'single'): string | null {
    const base = buttonBaseFor(mode);
    const link = (webinarLink || "").trim();
    if (!base || !link.startsWith(`${base}/`)) return null;

    const suffix = link.slice(base.length + 1).replace(/^\/+/, "");
    return suffix || null;
}

class SendWebinarReminderService {
    private phoneNumber: string;
    private webinarLink: string;
    private mode: WebinarLinkMode;

    constructor(phoneNumber: string, webinarLink: string, mode: WebinarLinkMode = 'single') {
        this.phoneNumber = phoneNumber;
        this.webinarLink = webinarLink;
        this.mode = mode;
    }

    async sendReminder() {
        const template = templateFor(this.mode);
        const suffix = template ? webinarButtonSuffix(this.webinarLink, this.mode) : null;

        if (!suffix) {
            logger.warn(
                `${SendWebinarReminderService.fallbackReason(this.webinarLink, this.mode)} — ` +
                `falling back to the live-class template (link inline in the body) for ${this.phoneNumber}`
            );
            return new SendReminderService(this.phoneNumber, this.webinarLink).sendReminder();
        }

        logger.info(
            `Sending WhatsApp webinar reminder (${this.mode}) to ${this.phoneNumber} with webinar link: ${this.webinarLink}`
        );

        // Button URL variable = trailing segment of the link; body has no variables.
        const result = await sendMsg91WaTemplate(this.phoneNumber, template, {
            buttonValue: suffix
        });

        if (result.success) {
            logger.info(`WhatsApp webinar reminder sent successfully to ${this.phoneNumber} (Join Now → ${this.webinarLink})`);
            return new serviceResponse(true, 200, "Webinar reminder sent successfully", {
                phoneNumber: this.phoneNumber,
                webinarLink: this.webinarLink,
                mode: this.mode
            });
        }

        logger.error(`Failed to send WhatsApp webinar reminder to ${this.phoneNumber}`);
        return new serviceResponse(false, 500, "Failed to send webinar reminder", null);
    }

    /** Why a link can't use its mode's button template — for the warning log. */
    private static fallbackReason(webinarLink: string, mode: WebinarLinkMode): string {
        if (!templateFor(mode)) {
            return `No MSG91 template configured for webinar link mode "${mode}"`;
        }
        return `Webinar link "${webinarLink}" is not under ${buttonBaseFor(mode)} (mode "${mode}")`;
    }

    /**
     * Send bulk webinar reminders to multiple phone numbers.
     * Same shape as SendReminderService.sendBulkReminders so the two are
     * interchangeable at the call site.
     */
    static async sendBulkReminders(phoneNumbers: string[], webinarLink: string, mode: WebinarLinkMode = 'single') {
        // Decide the fallback once for the whole batch rather than per recipient,
        // so an off-base link logs a single warning instead of one per student.
        const usesButton = Boolean(templateFor(mode)) && Boolean(webinarButtonSuffix(webinarLink, mode));
        if (!usesButton) {
            logger.warn(
                `${SendWebinarReminderService.fallbackReason(webinarLink, mode)} — ` +
                `sending the live-class template (link inline in the body) to ${phoneNumbers.length} student(s)`
            );
            return SendReminderService.sendBulkReminders(phoneNumbers, webinarLink);
        }

        const results = [];

        for (const phoneNumber of phoneNumbers) {
            const reminderService = new SendWebinarReminderService(phoneNumber, webinarLink, mode);
            const result = await reminderService.sendReminder();
            results.push({
                phoneNumber,
                success: result.success,
                message: result.message
            });
        }

        const successCount = results.filter(r => r.success).length;
        const failureCount = results.filter(r => !r.success).length;

        logger.info(`Bulk webinar reminder results: ${successCount} successful, ${failureCount} failed`);

        return new serviceResponse(
            failureCount === 0,
            failureCount === 0 ? 200 : 207,
            `Webinar reminders sent: ${successCount} successful, ${failureCount} failed`,
            results
        );
    }
}

export default SendWebinarReminderService;
