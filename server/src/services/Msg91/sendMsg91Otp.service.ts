import { env } from "@/config/configurations";
import axios from "axios";
import serviceResponse from "@/utils/serviceResponse";
import logger from "@/utils/logger";
import { createWhatsappLog, recordWhatsappLog, type IWhatsappLog } from "@/models/AuditLog/whatsappLog.model";
import { currentClassLinkContext, currentRetryInfo } from "@/services/Msg91/sendContext";

/**
 * MSG91 WhatsApp Business API sender.
 *
 * Delivers approved WhatsApp templates via MSG91. This is a DELIVERY channel
 * only — any OTP is still generated and verified against our own database.
 *
 * - sendMsg91WaTemplate(): generic template sender (body variables + optional button).
 * - sendMsg91Otp(): convenience wrapper for "Authentication" OTP templates, where the
 *   OTP value is injected into both the body variable and the copy-code button.
 *
 * Requires MSG91_AUTH_KEY, MSG91_WA_INTEGRATED_NUMBER and a template name.
 */
const MSG91_TIMEOUT_MS = 10000;

export interface Msg91WaTemplateOptions {
    // Ordered body variable values -> body_1, body_2, ...
    bodyValues?: string[];
    // Value for a single copy-code / URL button -> button_1 (used by Authentication templates).
    buttonValue?: string;
    /**
     * Value for a SECOND url button -> button_2.
     *
     * A WhatsApp url button is `<base>/{{1}}` with the base fixed when the
     * template is approved, so each button carries its own single variable —
     * they are not shared or numbered globally.
     */
    buttonValue2?: string;
}

export function normalizeMobile(phoneNumber: string): string {
    // MSG91 expects country code + number, digits only (e.g. 919876543210).
    const digits = (phoneNumber || "").replace(/\D/g, "");
    // Bare 10-digit Indian numbers get the 91 country code prepended.
    if (digits.length === 10) {
        return `91${digits}`;
    }
    return digits;
}

function buildComponents(options: Msg91WaTemplateOptions): Record<string, any> {
    const components: Record<string, any> = {};
    (options.bodyValues || []).forEach((value, idx) => {
        components[`body_${idx + 1}`] = { type: "text", value };
    });
    if (options.buttonValue !== undefined) {
        components.button_1 = { subtype: "url", type: "text", value: options.buttonValue };
    }
    if (options.buttonValue2 !== undefined) {
        components.button_2 = { subtype: "url", type: "text", value: options.buttonValue2 };
    }
    return components;
}

/**
 * Sends any approved MSG91 WhatsApp template.
 *
 * @param phoneNumber  recipient phone number (any format; normalized internally)
 * @param templateName approved MSG91 WhatsApp template name
 * @param options      body variable values and optional button value
 */
export async function sendMsg91WaTemplate(
    phoneNumber: string,
    templateName: string | undefined,
    options: Msg91WaTemplateOptions = {}
) {
    // Every template message stores its exact payload, so a failure can be
    // retried. Never an OTP: the code must not sit in the logs, and a re-sent
    // OTP would be stale. A class link also carries its context (who, which
    // class, which link) so support can be told.
    const classLink = currentClassLinkContext(phoneNumber);
    const retry = classLink?.retry ?? currentRetryInfo();
    const isOtp = Boolean(templateName) && (templateName === env.msg91WaOtpTemplate || /otp|auth/i.test(String(templateName)));
    const log = async (entry: IWhatsappLog) => {
        const extra = {
            payload: templateName && !isOtp ? { template: templateName, options: { ...options } } : null,
            attempt: retry?.attempt ?? 1,
            retry_of: (retry?.retryOf as any) ?? null
        };
        if (!classLink) return recordWhatsappLog({ ...entry, ...extra });
        await createWhatsappLog({ ...entry, ...extra, context: classLink.context });
    };

    try {
        if (!env.msg91AuthKey || !env.msg91WaIntegratedNumber || !templateName) {
            logger.error("MSG91 WhatsApp not configured (missing MSG91_AUTH_KEY, MSG91_WA_INTEGRATED_NUMBER or template name) — cannot send message");
            await log({ phone: phoneNumber, template: templateName, success: false, error: "MSG91 not configured", failure_code: "not_configured", failure_reason: "MSG91 not configured" });
            return new serviceResponse(false, 500, "MSG91 WhatsApp not configured", null);
        }

        const mobile = normalizeMobile(phoneNumber);
        if (!mobile) {
            logger.error("MSG91 WhatsApp send skipped — invalid phone number");
            await log({ phone: phoneNumber, template: templateName, success: false, error: "Invalid phone number", failure_code: "invalid_phone", failure_reason: "Invalid phone number" });
            return new serviceResponse(false, 400, "Invalid phone number for MSG91", null);
        }

        const response = await axios.post(
            env.msg91WaBaseUri as string,
            {
                integrated_number: env.msg91WaIntegratedNumber,
                content_type: "template",
                payload: {
                    messaging_product: "whatsapp",
                    type: "template",
                    template: {
                        name: templateName,
                        language: {
                            code: env.msg91WaLang,
                            policy: "deterministic"
                        },
                        to_and_components: [
                            {
                                to: [mobile],
                                components: buildComponents(options)
                            }
                        ]
                    }
                }
            },
            {
                headers: {
                    authkey: env.msg91AuthKey as string,
                    "Content-Type": "application/json",
                    accept: "application/json"
                },
                timeout: MSG91_TIMEOUT_MS
            }
        );

        // MSG91 responses:
        //   success → { status:"success", hasError:false, request_id:"...", data:"...in process..." }
        //   failure → { status:"fail",    hasError:true,  errors:"..." }
        const body = response?.data || {};
        const ok = response.status === 200 && body.hasError !== true && body.status !== "fail";
        if (ok) {
            /**
             * ACCEPTED, not delivered — and the difference matters.
             *
             * Meta validates the template separately and drops a message whose
             * variable count does not match the approved body, but MSG91 has
             * already answered 200 by then. So a template mismatch looks like a
             * clean success everywhere on our side and the customer simply
             * never receives anything.
             *
             * The variable counts go in the line because they are the thing you
             * need in that situation: compare them against the {{n}} count of
             * the approved template. request_id is the handle to look up the
             * real delivery outcome in MSG91 → Reports.
             */
            const shape = `body_vars=${(options.bodyValues || []).length}` +
                `, buttons=${[options.buttonValue, options.buttonValue2].filter((v) => v !== undefined).length}`;
            logger.info(
                `MSG91 WhatsApp "${templateName}" accepted (NOT yet delivered) for ${mobile} ` +
                `(${shape}, lang: ${env.msg91WaLang}, request_id: ${body.request_id || "n/a"})`
            );
            await log({ phone: mobile, template: templateName, success: true, requestId: body.request_id || null });
            return new serviceResponse(true, 200, "Message sent successfully via MSG91 WhatsApp", {
                phoneNumber: mobile,
                requestId: body.request_id || null
            });
        }

        logger.error(`MSG91 WhatsApp send rejected for ${mobile}: ${JSON.stringify(body)}`);
        const rejection = JSON.stringify(body).slice(0, 500);
        await log({ phone: mobile, template: templateName, success: false, error: rejection, failure_code: "msg91_rejected", failure_reason: rejection });
        return new serviceResponse(false, 500, "Failed to send message via MSG91 WhatsApp", null);
    } catch (error: any) {
        logger.error("Failed to send message via MSG91 WhatsApp: " + (error.message || error));
        if (error.response) {
            logger.error(`MSG91 API error response: ${JSON.stringify(error.response.data)}`);
        }
        const errMsg = error.response ? JSON.stringify(error.response.data) : (error.message || String(error));
        // A timeout or a network/5xx error is worth retrying; a 4xx is not.
        const httpStatus: number | undefined = error.response?.status;
        const failureCode = error.response ? `http_${httpStatus ?? "error"}` : "network";
        await log({ phone: phoneNumber, template: templateName, success: false, error: errMsg.slice(0, 500), failure_code: failureCode, failure_reason: errMsg.slice(0, 500) });
        return new serviceResponse(false, 500, "Failed to send message via MSG91 WhatsApp", null);
    }
}

/**
 * A free-form (session) WhatsApp text: a reply to a message she sent.
 *
 * WhatsApp only allows these within 24 hours of her last message, which a
 * reply always is; anything we start ourselves must be a template. Logged in
 * WhatsappLog under the template name "session_text".
 */
export async function sendMsg91WaText(phoneNumber: string, text: string) {
    if (!text.trim()) {
        recordWhatsappLog({ phone: phoneNumber, template: "session_text", success: false, error: "Empty text" });
        return new serviceResponse(false, 400, "Empty text", null);
    }
    return sendSession(phoneNumber, "session_text", { content_type: "text", text });
}

/** A reply button: id comes back when she taps it; title is at most 20 characters. */
export interface WaReplyButton { id: string; title: string }
/** A list row: title at most 24 characters, description at most 72. */
export interface WaListRow { id: string; title: string; description?: string }

export type WaInteractive =
    | { type: "button"; body: string; buttons: WaReplyButton[] }
    | { type: "list"; body: string; buttonText: string; rows: WaListRow[] };

/**
 * A session message with tap-to-answer reply buttons (up to 3) or a list (up
 * to 10 rows), in WhatsApp's interactive format. Like session text, only
 * within 24 hours of her last message.
 */
export async function sendMsg91WaInteractive(phoneNumber: string, message: WaInteractive) {
    const action = message.type === "button"
        ? { buttons: message.buttons.map((b) => ({ type: "reply", reply: { id: b.id, title: b.title } })) }
        : {
            button: message.buttonText,
            sections: [{
                title: "Options",
                rows: message.rows.map((r) => ({ id: r.id, title: r.title, ...(r.description ? { description: r.description } : {}) }))
            }]
        };
    return sendSession(phoneNumber, `session_${message.type}`, {
        content_type: "interactive",
        interactive: { type: message.type, body: { text: message.body }, action }
    });
}

/** Posts one session (non-template) message to MSG91 and logs the outcome. */
async function sendSession(phoneNumber: string, template: string, content: Record<string, unknown>) {
    const mobile = normalizeMobile(phoneNumber);
    if (!env.msg91AuthKey || !env.msg91WaIntegratedNumber) {
        logger.error("MSG91 WhatsApp not configured — cannot send session message");
        recordWhatsappLog({ phone: phoneNumber, template, success: false, error: "MSG91 not configured" });
        return new serviceResponse(false, 500, "MSG91 WhatsApp not configured", null);
    }
    if (!mobile) {
        recordWhatsappLog({ phone: phoneNumber, template, success: false, error: "Invalid phone" });
        return new serviceResponse(false, 400, "Invalid phone number", null);
    }
    try {
        const response = await axios.post(
            env.msg91WaSessionUri,
            { integrated_number: env.msg91WaIntegratedNumber, recipient_number: mobile, ...content },
            {
                headers: { authkey: env.msg91AuthKey as string, "Content-Type": "application/json", accept: "application/json" },
                timeout: MSG91_TIMEOUT_MS
            }
        );
        const body = response?.data || {};
        const ok = response.status === 200 && body.hasError !== true && body.status !== "fail";
        if (ok) {
            recordWhatsappLog({ phone: mobile, template, success: true, requestId: body.request_id || null });
            return new serviceResponse(true, 200, "Session message sent", { phoneNumber: mobile, requestId: body.request_id || null });
        }
        logger.error(`MSG91 ${template} rejected for ${mobile}: ${JSON.stringify(body)}`);
        recordWhatsappLog({ phone: mobile, template, success: false, error: JSON.stringify(body).slice(0, 500) });
        return new serviceResponse(false, 500, "MSG91 rejected the session message", null);
    } catch (error: any) {
        const errMsg = error?.response ? JSON.stringify(error.response.data) : (error?.message || String(error));
        logger.error(`MSG91 ${template} failed for ${mobile}: ${errMsg}`);
        recordWhatsappLog({ phone: mobile, template, success: false, error: errMsg.slice(0, 500) });
        return new serviceResponse(false, 500, "Failed to send session message", null);
    }
}

/**
 * Convenience wrapper for WhatsApp "Authentication" OTP templates.
 * The OTP is injected into both the body variable and the copy-code button.
 *
 * @param phoneNumber  recipient phone number (any format; normalized internally)
 * @param otp          the OTP to deliver
 * @param templateName approved MSG91 WhatsApp template name
 */
export async function sendMsg91Otp(phoneNumber: string, otp: string, templateName?: string) {
    return sendMsg91WaTemplate(phoneNumber, templateName, { bodyValues: [otp], buttonValue: otp });
}

export default sendMsg91Otp;
