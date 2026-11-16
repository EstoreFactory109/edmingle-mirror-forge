import { handleStudentMessage } from "@/services/Assistant/studentAssistant.service";
import logger from "@/utils/logger";
import { handleFunnelMessage } from "./whatsappFunnel.service";

/**
 * Where an inbound WhatsApp message (not STOP/START) goes: a lead, or anyone
 * midway through buying, to the WhatsApp funnel; a current student to the
 * student assistant. Each has its own switch; with both off nothing replies.
 */
export async function routeInboundMessage(phone: string, text: string, now: Date = new Date()): Promise<void> {
    try {
        if (await handleFunnelMessage(phone, text, now)) return;
        await handleStudentMessage(phone, text, now);
    } catch (error: any) {
        logger.error(`WhatsApp inbound routing failed for ${phone}: ${error?.message ?? error}`);
    }
}
