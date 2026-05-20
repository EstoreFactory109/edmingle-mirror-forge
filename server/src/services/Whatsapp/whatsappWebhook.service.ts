/**
 * Handles inbound WhatsApp webhook events from Meta:
 *   1. Verifies HMAC signature (X-Hub-Signature-256) against APP_SECRET.
 *   2. Parses Meta's webhook payload to extract sender phone + text body.
 *   3. Looks up the sender in Profile (flexible phone match).
 *   4. Routes the question through the existing AI service.
 *   5. Sends the AI's answer back via Meta Cloud API.
 *
 * Unknown senders get a brief "please register" reply, not silenced.
 */

import crypto from 'crypto';
import AIService from '@/services/ai/ai.service';
import aiRepository from '@/repository/ai/ai.repository';
import { sendTextMessage } from '@/services/Whatsapp/sendWhatsAppMessage.service';
import logger from '@/utils/logger';

const aiService = new AIService();

const UNKNOWN_SENDER_REPLY =
    "Hi! I couldn't find an account linked to this number. Please register on our portal or contact support, and then message us again.";

const GENERIC_FAILURE_REPLY =
    "Something went wrong while processing your question. Please try again in a moment.";

const NON_TEXT_REPLY =
    "I can only understand text messages right now. Please send your question as text.";

// Standalone greetings, mentions of "pmate"/"p-mate"/"p mate", and explicit help
// commands trigger the canned capabilities reply. Designed NOT to match real
// questions that happen to start with "hi" (e.g. "Hi, when is my class?").
function isHelpRequest(text: string): boolean {
    const t = text.trim().toLowerCase();
    if (!t) return false;
    if (/^(hi|hello|hey|hola|namaste|namaskar)[\s!.,?]*$/.test(t)) return true;
    if (/\bp\s*-?\s*mate\b/.test(t)) return true;
    if (/^(help|menu|start)[\s!.,?]*$/.test(t)) return true;
    if (/what (can|do) (you|u) (do|offer|help)/.test(t)) return true;
    return false;
}

function buildHelpReply(firstName: string | null): string {
    const greeting = firstName ? `Hi ${firstName}!` : 'Hi!';
    return [
        `${greeting} I'm Pmate, your WhatsApp assistant.`,
        '',
        "Here's what I can help you with — just ask in plain English:",
        '',
        '- Class schedule: "When is my next class?", "My classes next week"',
        '- Meeting links: "Send me today\'s class link"',
        '- Recordings: "Yesterday evening recording", "Today\'s morning class recording"',
        '- Enrollment status: "Are my courses still active?"',
        '- Payment history: "Show my recent payments"',
        '- Course content: "What materials do I have?"',
        '- Extra classes: "Any extra sessions this week?"',
        '- Profile: "Show my profile"',
        '',
        "You can write in any language — I'll figure it out. What would you like to know?"
    ].join('\n');
}

// Verifies Meta's X-Hub-Signature-256 header. The signature is HMAC-SHA256(rawBody, APP_SECRET).
export function verifySignature(rawBody: Buffer | string, headerSignature: string | undefined): boolean {
    const appSecret = process.env.APP_SECRET;
    if (!appSecret) {
        logger.error('APP_SECRET not set — refusing to verify webhook signature.');
        return false;
    }
    if (!headerSignature || !headerSignature.startsWith('sha256=')) return false;

    const expected = crypto
        .createHmac('sha256', appSecret)
        .update(rawBody)
        .digest('hex');
    const provided = headerSignature.slice('sha256='.length);

    const expectedBuf = Buffer.from(expected, 'hex');
    const providedBuf = Buffer.from(provided, 'hex');
    if (expectedBuf.length !== providedBuf.length) return false;
    return crypto.timingSafeEqual(expectedBuf, providedBuf);
}

// Meta sends an inbound message inside a deeply nested structure:
//   entry[0].changes[0].value.messages[0]
// We only care about text messages; everything else (statuses, reactions, etc.) is ignored.
interface ParsedInboundText {
    from: string;
    text: string;
    waMessageId: string;
}

export function extractInboundTextMessages(payload: any): ParsedInboundText[] {
    const results: ParsedInboundText[] = [];
    const entries = Array.isArray(payload?.entry) ? payload.entry : [];
    for (const entry of entries) {
        const changes = Array.isArray(entry?.changes) ? entry.changes : [];
        for (const change of changes) {
            const messages = Array.isArray(change?.value?.messages) ? change.value.messages : [];
            for (const msg of messages) {
                if (msg?.type === 'text' && typeof msg.text?.body === 'string' && typeof msg.from === 'string') {
                    results.push({
                        from: msg.from,
                        text: msg.text.body,
                        waMessageId: msg.id
                    });
                }
            }
        }
    }
    return results;
}

// Detects non-text messages we received (image, audio, sticker, etc.) so we can
// reply with a "text only please" nudge.
export function extractInboundNonTextSenders(payload: any): string[] {
    const senders: string[] = [];
    const entries = Array.isArray(payload?.entry) ? payload.entry : [];
    for (const entry of entries) {
        const changes = Array.isArray(entry?.changes) ? entry.changes : [];
        for (const change of changes) {
            const messages = Array.isArray(change?.value?.messages) ? change.value.messages : [];
            for (const msg of messages) {
                if (msg?.type && msg.type !== 'text' && typeof msg.from === 'string') {
                    senders.push(msg.from);
                }
            }
        }
    }
    return senders;
}

// In-memory dedupe so a Meta retry of the same message doesn't trigger two AI runs + two replies.
// 1000-item LRU is plenty for webhook volume; if process restarts we accept the at-most-once dedupe is reset.
const processedMessageIds = new Set<string>();
const MAX_DEDUPE_SIZE = 1000;

function markProcessed(messageId: string): void {
    if (processedMessageIds.size >= MAX_DEDUPE_SIZE) {
        const first = processedMessageIds.values().next().value;
        if (first !== undefined) processedMessageIds.delete(first);
    }
    processedMessageIds.add(messageId);
}

async function handleSingleMessage(msg: ParsedInboundText): Promise<void> {
    if (processedMessageIds.has(msg.waMessageId)) {
        logger.info(`Duplicate WhatsApp webhook delivery ${msg.waMessageId} — ignoring.`);
        return;
    }
    markProcessed(msg.waMessageId);

    logger.info(`WhatsApp inbound from ${msg.from}: ${msg.text}`);

    const lookup = await aiRepository.findStudentByAnyPhone(msg.from);

    // Greetings / "hi pmate" / "help" → canned capabilities reply.
    // Sent regardless of registration so unregistered senders also see what the bot does.
    if (isHelpRequest(msg.text)) {
        const firstName = lookup.success && lookup.data ? lookup.data.first_name : null;
        await sendTextMessage(msg.from, buildHelpReply(firstName));
        return;
    }

    if (!lookup.success || !lookup.data) {
        await sendTextMessage(msg.from, UNKNOWN_SENDER_REPLY);
        return;
    }

    const askResult = await aiService.askStudent(lookup.data.phone, msg.text);
    const replyText = askResult.data?.answer?.trim() || GENERIC_FAILURE_REPLY;

    const sendResult = await sendTextMessage(msg.from, replyText);
    if (!sendResult.success) {
        logger.error(`Failed to send WhatsApp reply to ${msg.from}: ${sendResult.error}`);
    }
}

export async function processInboundWebhook(payload: any): Promise<void> {
    const textMessages = extractInboundTextMessages(payload);
    const nonTextSenders = extractInboundNonTextSenders(payload);

    await Promise.all([
        ...textMessages.map(handleSingleMessage),
        ...nonTextSenders.map(from => sendTextMessage(from, NON_TEXT_REPLY))
    ]);
}
