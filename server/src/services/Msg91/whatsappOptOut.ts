import Profile from "@/models/Profile/profile.model";
import WhatsappInbound from "@/models/AuditLog/whatsappInbound.model";
import { normalizeMobile } from "@/services/Msg91/sendMsg91Otp.service";
import { tappedReplyId } from "@/services/WhatsappFunnel/buttons";
import logger from "@/utils/logger";

/**
 * STOP handling for the funnel's promotional WhatsApps.
 *
 * Every marketing template ends "Reply STOP to opt out", so a STOP has to
 * actually stop them. It blocks the offers and check-ins only: class links,
 * receipts and OTPs are what she paid for and keep coming.
 */

/** Whether a profile (read with `whatsapp_marketing_opt_out_at`) has opted out. */
export function isMarketingOptedOut(profile: { whatsapp_marketing_opt_out_at?: Date | null } | null | undefined): boolean {
    return !!profile?.whatsapp_marketing_opt_out_at;
}

const STOP_WORDS = /^(stop|stop all|unsubscribe|opt out|optout|cancel messages|band karo|band)$/;
const START_WORDS = /^(start|unstop|resume|subscribe)$/;

/** What a reply asks for. Exact words only: "please don't stop the classes" is not a STOP. */
export function classifyReply(text: string | undefined | null): "opt_out" | "opt_in" | "none" {
    const clean = String(text ?? "").toLowerCase().replace(/[^a-z\s]/g, " ").replace(/\s+/g, " ").trim();
    if (STOP_WORDS.test(clean)) return "opt_out";
    if (START_WORDS.test(clean)) return "opt_in";
    return "none";
}

const firstString = (...values: unknown[]): string => {
    for (const value of values) {
        if (typeof value === "string" && value.trim()) return value.trim();
        if (typeof value === "number") return String(value);
    }
    return "";
};

/**
 * The sender and text of an inbound webhook, tolerant of the shapes MSG91 and
 * Meta's own Cloud API use, so a payload-format change degrades to "logged,
 * nothing done" rather than an error.
 */
export function parseInbound(body: any): { phone: string; text: string; messageId: string | null } | null {
    const payload = Array.isArray(body) ? body[0] : body;
    if (!payload || typeof payload !== "object") return null;

    // Meta Cloud API style: entry[].changes[].value.messages[]
    const cloud = payload?.entry?.[0]?.changes?.[0]?.value?.messages?.[0];
    const content = typeof payload.content === "string"
        ? (() => { try { return JSON.parse(payload.content); } catch { return { text: payload.content }; } })()
        : payload.content;

    const phone = firstString(
        payload.customerNumber, payload.customer_number, payload.mobile, payload.from, payload.sender,
        payload.senderNumber, payload.waId, payload.wa_id, cloud?.from
    );
    // A tapped button or list row: its id ("1", "2", "yes") reads like a typed answer.
    const text = firstString(
        tappedReplyId(payload.interactive), tappedReplyId(cloud?.interactive),
        payload.text, payload.message, payload.body, payload.messageText,
        content?.text, content?.body, payload.text?.body, cloud?.text?.body,
        payload.button?.text, cloud?.button?.text, payload.interactive?.button_reply?.title
    );
    const messageId = firstString(
        payload.messageId, payload.message_id, payload.msgId, payload.uuid, payload.id, cloud?.id
    ) || null;
    const digits = normalizeMobile(phone);
    if (!digits) return null;
    return { phone: digits, text, messageId };
}

/**
 * Logs a reply, and applies STOP / START to the profile behind the number.
 *
 * null for a payload with no sender, and for a message already received (MSG91
 * redelivers a webhook it thinks failed) — so nothing downstream runs twice.
 */
export async function handleInboundReply(
    body: unknown
): Promise<{ phone: string; text: string; action: "opt_out" | "opt_in" | "none" } | null> {
    const parsed = parseInbound(body);
    if (!parsed) {
        logger.warn("MSG91 inbound: payload had no recognisable sender — logged nothing");
        return null;
    }
    const action = classifyReply(parsed.text);
    try {
        await WhatsappInbound.create({
            phone: parsed.phone, text: parsed.text.slice(0, 2000), action,
            message_id: parsed.messageId ?? undefined, raw: body
        });
    } catch (error: any) {
        if (error?.code === 11000) {
            logger.info(`MSG91 inbound: message ${parsed.messageId} already received — ignored`);
            return null;
        }
        throw error;
    }

    if (action !== "none") {
        // Profile.phone is stored in several shapes: 91…, +91…, "+91 …", bare 10 digits.
        const last10 = parsed.phone.slice(-10);
        const candidates = [...new Set([
            parsed.phone, `+${parsed.phone}`, last10, `+91${last10}`, `+91 ${last10}`, `+91-${last10}`, `91${last10}`
        ])];
        const result = await Profile.updateMany(
            { phone: { $in: candidates } },
            { $set: { whatsapp_marketing_opt_out_at: action === "opt_out" ? new Date() : null } }
        );
        logger.info(`MSG91 inbound: ${action} for ${parsed.phone} (${result.modifiedCount} profile(s))`);
    }
    return { phone: parsed.phone, text: parsed.text, action };
}
