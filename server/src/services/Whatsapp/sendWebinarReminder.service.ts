import { env } from "@/config/configurations";
import serviceResponse from "@/utils/serviceResponse";
import logger from "@/utils/logger";
import { sendMsg91WaTemplate } from "@/services/Msg91/sendMsg91Otp.service";
import SendReminderService from "@/services/Whatsapp/sendReminder.service";
import { isLinkExpiryConfigured, mintForRecipients, type WebinarLinkResult } from "@/services/WebinarLink/webinarLink.service";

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
 *
 * ---- OPTIONAL: expiring links -------------------------------------------
 * When link expiry is configured (see webinarLink.service.ts) each recipient
 * gets their OWN link — `<LINK_BASE_URL>/r/<token>`, served by this app — that
 * stops working after a few clicks or a couple of days, so a forwarded link
 * dies. This REUSES the templates above; no new template is approved.
 *
 * `linkDelivery` picks how it is delivered:
 *
 *   'inline' -> the live-class template, link in the BODY. Works with the
 *               templates exactly as they are today, because a body variable
 *               accepts any URL. This is the mode to run while the webinar
 *               templates are In Review after a button edit.
 *   'button' -> the webinar templates above, the TOKEN as the button value.
 *               Requires their approved button URL to have been edited from the
 *               WebinarJam / listing-page base to <LINK_BASE_URL>/r/{{1}}.
 *               One base serves BOTH modes' templates.
 *
 * Expiry is strictly additive and fails open. Note the fallback for a recipient
 * WITHOUT a token differs by mode, and this matters: in 'button' mode the
 * templates' base is our /r/ endpoint, so a raw webinar suffix would build a
 * 404. Such recipients are sent inline with the ORIGINAL link instead, rather
 * than through a button that cannot work.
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

/** Whether the link goes in the message body instead of a "Join Now" button. */
function usesInlineDelivery(): boolean {
    return env.linkDelivery !== 'button';
}

class SendWebinarReminderService {
    private phoneNumber: string;
    private webinarLink: string;
    private mode: WebinarLinkMode;
    /** Injected by sendBulkReminders when an expiring link was minted for this recipient. */
    private expiringLink: WebinarLinkResult | null;

    constructor(
        phoneNumber: string,
        webinarLink: string,
        mode: WebinarLinkMode = 'single',
        expiringLink: WebinarLinkResult | null = null
    ) {
        this.phoneNumber = phoneNumber;
        this.webinarLink = webinarLink;
        this.mode = mode;
        this.expiringLink = expiringLink;
    }

    async sendReminder() {
        if (this.expiringLink) {
            // Inline: the live-class template's link is a BODY variable, so it
            // takes the whole URL. No template edit needed.
            if (usesInlineDelivery()) {
                logger.info(
                    `Sending WhatsApp webinar reminder (expiring link, inline) to ${this.phoneNumber}: ` +
                    `${this.expiringLink.url} → ${this.webinarLink}`
                );
                return new SendReminderService(this.phoneNumber, this.expiringLink.url).sendReminder();
            }

            // Button: the webinar template, with the token as button_1. We build
            // the URL ourselves, so the token IS the button value — no parsing.
            const template = templateFor(this.mode);
            if (template) {
                logger.info(
                    `Sending WhatsApp webinar reminder (expiring link, ${this.mode}) to ${this.phoneNumber}: ` +
                    `${this.expiringLink.url} → ${this.webinarLink}`
                );
                const result = await sendMsg91WaTemplate(this.phoneNumber, template, {
                    buttonValue: this.expiringLink.token
                });
                return SendWebinarReminderService.toResponse(result.success, this.phoneNumber, this.webinarLink, this.mode);
            }

            logger.warn(
                `No MSG91 template configured for webinar link mode "${this.mode}" — ` +
                `sending the expiring link inline to ${this.phoneNumber}`
            );
            return new SendReminderService(this.phoneNumber, this.expiringLink.url).sendReminder();
        }

        // No expiring link for this recipient.
        //
        // LINK_DELIVERY=button is a declaration that the webinar templates' approved
        // button base is our /r/ endpoint. In that state a raw webinar suffix ALWAYS
        // builds a dead button, so never send one — go inline with the original link.
        //
        // Deliberately NOT gated on isLinkExpiryConfigured(): the dangerous case is
        // exactly when the templates have been repointed but minting is off or
        // failing, which is the misconfiguration this guard exists to survive.
        if (!usesInlineDelivery()) {
            logger.warn(
                `No expiring link for ${this.phoneNumber} but LINK_DELIVERY=button, so the templates ` +
                `point at ${env.linkBaseUrl}/r — sending the original link inline rather than a button that would 404`
            );
            return new SendReminderService(this.phoneNumber, this.webinarLink).sendReminder();
        }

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

        return SendWebinarReminderService.toResponse(result.success, this.phoneNumber, this.webinarLink, this.mode);
    }

    /** The service response shape a button send returns, success or failure. */
    private static toResponse(success: boolean, phoneNumber: string, webinarLink: string, mode: WebinarLinkMode) {
        if (success) {
            logger.info(`WhatsApp webinar reminder sent successfully to ${phoneNumber} (Join Now → ${webinarLink})`);
            return new serviceResponse(true, 200, "Webinar reminder sent successfully", {
                phoneNumber,
                webinarLink,
                mode
            });
        }

        logger.error(`Failed to send WhatsApp webinar reminder to ${phoneNumber}`);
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
        // Per-recipient expiring links, when configured. The service already
        // swallows its own errors; this guard means even a bug in it costs the
        // expiry guard rather than the send.
        let expiringLinks = new Map<string, WebinarLinkResult>();
        if (isLinkExpiryConfigured()) {
            try {
                expiringLinks = await mintForRecipients(phoneNumbers, webinarLink);
            } catch (error: any) {
                logger.error(
                    `Expiring-link generation threw, sending original webinar links instead: ${error?.message || error}`
                );
            }
            if (expiringLinks.size < phoneNumbers.length) {
                logger.warn(
                    `Expiring links covered ${expiringLinks.size} of ${phoneNumbers.length} recipient(s) — ` +
                    `the rest receive the original webinar link`
                );
            }
        } else {
            // Unchanged original path. Decide the fallback once for the whole batch
            // rather than per recipient, so an off-base link logs a single warning
            // instead of one per student. With expiring links ON this is handled
            // per recipient instead, because coverage can be partial.
            const usesButton = Boolean(templateFor(mode)) && Boolean(webinarButtonSuffix(webinarLink, mode));
            if (!usesButton) {
                logger.warn(
                    `${SendWebinarReminderService.fallbackReason(webinarLink, mode)} — ` +
                    `sending the live-class template (link inline in the body) to ${phoneNumbers.length} student(s)`
                );
                return SendReminderService.sendBulkReminders(phoneNumbers, webinarLink);
            }
        }

        const results = [];

        for (const phoneNumber of phoneNumbers) {
            const reminderService = new SendWebinarReminderService(
                phoneNumber,
                webinarLink,
                mode,
                expiringLinks.get(phoneNumber) || null
            );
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
