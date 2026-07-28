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
 * cannot pass a whole URL. Every webinar link shares the same base, e.g.
 *
 *     https://event.webinarjam.com/k50r1k/register/6mnk54ag
 *     \___________ base (in the template) ________/\_ sent _/
 *
 * so we send only the trailing segment as the button value and let the template
 * supply the rest.
 *
 * The MSG91 template (MSG91_WA_WEBINAR_TEMPLATE) must therefore have NO body
 * variables and exactly one dynamic URL button of the form
 * <MSG91_WA_WEBINAR_BUTTON_BASE_URL>/{{1}}.
 *
 * If a schedule's webinar_link ever sits outside that base (a different webinar
 * platform, a changed WebinarJam account), the trailing segment would produce a
 * broken button — so we fall back to the live-class template, which puts the
 * full link inline in the body. The student still gets a working link.
 *
 * Live/Zoom class reminders are otherwise untouched — they always go through
 * SendReminderService with the link inline.
 */

/**
 * The part of `webinarLink` that goes into the button variable, or null if the
 * link doesn't sit under the configured base.
 */
export function webinarButtonSuffix(webinarLink: string): string | null {
    const base = (env.msg91WaWebinarButtonBaseUrl || "").trim().replace(/\/+$/, "");
    const link = (webinarLink || "").trim();
    if (!base || !link.startsWith(`${base}/`)) return null;

    const suffix = link.slice(base.length + 1).replace(/^\/+/, "");
    return suffix || null;
}

class SendWebinarReminderService {
    private phoneNumber: string;
    private webinarLink: string;

    constructor(phoneNumber: string, webinarLink: string) {
        this.phoneNumber = phoneNumber;
        this.webinarLink = webinarLink;
    }

    async sendReminder() {
        const suffix = webinarButtonSuffix(this.webinarLink);

        if (!suffix) {
            logger.warn(
                `Webinar link "${this.webinarLink}" is not under ${env.msg91WaWebinarButtonBaseUrl} — ` +
                `falling back to the live-class template (link inline in the body) for ${this.phoneNumber}`
            );
            return new SendReminderService(this.phoneNumber, this.webinarLink).sendReminder();
        }

        logger.info(`Sending WhatsApp webinar reminder to ${this.phoneNumber} with webinar link: ${this.webinarLink}`);

        // Button URL variable = trailing segment of the link; body has no variables.
        const result = await sendMsg91WaTemplate(this.phoneNumber, env.msg91WaWebinarTemplate, {
            buttonValue: suffix
        });

        if (result.success) {
            logger.info(`WhatsApp webinar reminder sent successfully to ${this.phoneNumber} (Join Now → ${this.webinarLink})`);
            return new serviceResponse(true, 200, "Webinar reminder sent successfully", {
                phoneNumber: this.phoneNumber,
                webinarLink: this.webinarLink
            });
        }

        logger.error(`Failed to send WhatsApp webinar reminder to ${this.phoneNumber}`);
        return new serviceResponse(false, 500, "Failed to send webinar reminder", null);
    }

    /**
     * Send bulk webinar reminders to multiple phone numbers.
     * Same shape as SendReminderService.sendBulkReminders so the two are
     * interchangeable at the call site.
     */
    static async sendBulkReminders(phoneNumbers: string[], webinarLink: string) {
        // Decide the fallback once for the whole batch rather than per recipient,
        // so an off-base link logs a single warning instead of one per student.
        if (!webinarButtonSuffix(webinarLink)) {
            logger.warn(
                `Webinar link "${webinarLink}" is not under ${env.msg91WaWebinarButtonBaseUrl} — ` +
                `sending the live-class template (link inline in the body) to ${phoneNumbers.length} student(s)`
            );
            return SendReminderService.sendBulkReminders(phoneNumbers, webinarLink);
        }

        const results = [];

        for (const phoneNumber of phoneNumbers) {
            const reminderService = new SendWebinarReminderService(phoneNumber, webinarLink);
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
