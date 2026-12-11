import { env } from "@/config/configurations";
import WhatsappConversation, { MAX_TURNS, type IConversationTurn } from "@/models/AuditLog/whatsappConversation.model";
import WhatsappInbound from "@/models/AuditLog/whatsappInbound.model";
import Profile from "@/models/Profile/profile.model";
import aiRepository from "@/repository/ai/ai.repository";
import { isAutomationEnabled } from "@/services/AutomationControl/automationControl.service";
import { sendMsg91WaTemplate, sendMsg91WaText } from "@/services/Msg91/sendMsg91Otp.service";
import { formatIstDate } from "@/services/Funnel/funnelSchedule";
import logger from "@/utils/logger";
import { callChatModel, type ChatMessage } from "./openaiChat";
import { extractUrls, isMedicalConcern, isSafeReply, MEDICAL_REPLY, toWhatsAppText } from "./safety";
import { formatIstMoment, runTool, TOOL_DEFINITIONS, type ToolContext, type ToolOutcome } from "./tools";

/**
 * The WhatsApp student assistant: a student messages the business number and
 * gets an answer from her own account — next class and link, schedule,
 * extra classes, plan and payments, pregnancy details, and class problems.
 *
 * Order of checks for every message, cheapest and safest first:
 *   switch on (and, while testing, a test number) → rate limit → a person has
 *   taken over → known student → a change waiting for YES → medical (to a
 *   person, never the model) → the model with tools → reply checked → sent.
 *
 * Never throws: the webhook has already answered MSG91.
 */

const HOUR = 60 * 60 * 1000;
const MAX_PER_HOUR = 20;
const MAX_PER_DAY = 60;
const HISTORY_TURNS = 8;
const MAX_TOOL_ROUNDS = 4;
const TIME_BUDGET_MS = 15_000;
const HANDOVER_SILENCE_MS = 12 * HOUR;
const PENDING_UPDATE_MS = 10 * 60 * 1000;

const portalUrl = () => `${env.funnelPublicBaseUrl}/student/dashboard`;
const joinUrl = () => `${env.funnelPublicBaseUrl}/f/${env.gmailLeadDefaultFunnelSlug}`;

const supportPhone = () => env.funnelSupportPhone;
/** Whenever the assistant cannot help: a person to call, every time. */
const supportLine = () => `Please call or WhatsApp our team on *${supportPhone()}* 📞`;

const FALLBACK = () =>
    `Sorry, I couldn't sort that out here 🙏 ${supportLine()}\nYou can also see your classes and plan in the student portal: ${portalUrl()}`;
const LIMIT_REPLY = "You've sent a lot of messages — let's pause here. Our team will look at your chat and reply if anything is pending.";
const NON_TEXT_REPLY = "Please type your question — I can't read voice notes, photos or files yet.";
const UNKNOWN_REPLY = () =>
    `Hi! This WhatsApp number is for Pregnancy 101 students, and this number isn't linked to a student account.\n` +
    `To join Rita's classes: ${joinUrl()}\nIf you've already joined with another number, please message from that number.`;

const YES = /^(yes|y|yeah|yep|ok|okay|confirm|haan|han|haa|ha|ho|hoy|हाँ|हां|हा|हो|होय)\b/i;

function systemPrompt(name: string, now: Date): string {
    const today = new Date(now.getTime() + 330 * 60_000).toISOString().slice(0, 10);
    return [
        `You are the WhatsApp assistant of Pregnancy 101 (P101), Rita's online pregnancy classes. You are talking to ${name}, a student. It is now ${formatIstMoment(now)} IST; today's date is ${today}. Work out "yesterday", "Monday" etc. from that date.`,
        "Rules:",
        `- Help with her classes, schedule, join links, extra classes, her plan and payments, her pregnancy details, and any problem she has with them, using the tools. Never guess a time, date, amount or link. If the tools don't have it, say so and give her the support number.`,
        "- Class links: NEVER send a class join link unless a tool result includes one (tools include it only when our automatic class-link message to her failed). Never offer a link she did not ask for.",
        "- \"I didn't get / can't find my class link\" or \"my link expired\": call check_class_problem and do exactly what its findings say. If our message was delivered, tell her when it was sent in this chat and give her the support number to contact; do not send the link.",
        "- Classes are pre-recorded videos released on a schedule. Do NOT say they are live webinars or live-only. If she asks for recordings, explain that the class itself is pre-recorded and she should use the latest class video link sent on WhatsApp.",
        "- \"Can't watch / can't play / class not starting / link not opening\" means her scheduled pre-recorded class video is not opening or playing: never ask whether it is live or recorded. Call check_join_problem and use its findings (e.g. the class video is not available until the scheduled time, or her link expired) and its steps. Do not talk about when links are sent unless the findings say so.",
        `- If the steps don't help, or she says it is still not working, give the support number: call or WhatsApp ${supportPhone()}.`,
        "- Read her message and the conversation: never ask the same question twice, and never ask something she has already answered. If her message is clear, act on it.",
        `- If a finding says to hand over, if the steps don't fix it, if she reports the same problem again, or you cannot help: call handover_to_team and give her the support number: call or WhatsApp ${supportPhone()}.`,
        `- The student portal (${portalUrl()}) also shows her classes and plan.`,
        "- Share a link only exactly as a tool returned it.",
        `- Never give medical, health, diet, medicine or exercise-safety advice. For that, and for complaints, refunds, cancelling her plan, or if she asks for a person, call handover_to_team and give her the support number (${supportPhone()}).`,
        "- To change her due date, pregnancy stage or trimester, call propose_pregnancy_update, then ask her to reply YES.",
        "- Reply in the same language and script she wrote in: English, Hindi, Marathi or Hinglish.",
        "- Be warm and brief: under 600 characters, plain text, no markdown, no tables. Use the times exactly as the tools give them."
    ].join("\n");
}

async function pushTurns(phone: string, studentId: string | null, turns: IConversationTurn[]) {
    await WhatsappConversation.updateOne(
        { phone },
        {
            $push: { turns: { $each: turns, $slice: -MAX_TURNS } },
            ...(studentId ? { $set: { student_id: studentId } } : {})
        }
    );
}

async function reply(phone: string, studentId: string | null, userText: string, answer: string, now: Date, tools?: string[]) {
    const result = await sendMsg91WaText(phone, answer);
    if (!result.success) logger.error(`Assistant: reply to ${phone} not sent: ${result.message}`);
    await pushTurns(phone, studentId, [
        { role: "user", text: userText.slice(0, 4000), at: now },
        { role: "assistant", text: answer, tools: tools?.length ? tools : undefined, at: now }
    ]);
}

async function handOver(phone: string, name: string, reason: string, now: Date) {
    // The bot steps back only when a person has actually been told; otherwise
    // nobody would answer her, so it keeps helping (she has the support number).
    const alerting = Boolean(env.whatsappAssistantAlertPhone && env.msg91WaAssistantAlertTemplate);
    await WhatsappConversation.updateOne(
        { phone },
        {
            $set: {
                handover_reason: reason.slice(0, 500),
                ...(alerting ? { needs_human_until: new Date(now.getTime() + HANDOVER_SILENCE_MS) } : {})
            }
        }
    );
    logger.warn(`Assistant: ${phone} (${name}) handed to the team — ${reason}`);
    if (env.whatsappAssistantAlertPhone && env.msg91WaAssistantAlertTemplate) {
        const alert = await sendMsg91WaTemplate(env.whatsappAssistantAlertPhone, env.msg91WaAssistantAlertTemplate, {
            bodyValues: [`${name} (${phone})`, reason.slice(0, 200)]
        });
        if (!alert.success) logger.error(`Assistant: team alert not sent: ${alert.message}`);
    }
}

/** Pregnancy week from a due date (40 weeks at the due date), clamped to 1–42. */
function weekFromDueDate(due: Date, now: Date): number {
    const weeksLeft = (due.getTime() - now.getTime()) / (7 * 24 * HOUR);
    return Math.min(42, Math.max(1, Math.floor(40 - weeksLeft)));
}

/** While WHATSAPP_ASSISTANT_TEST_PHONES is set, only those numbers are answered (assistant and funnel alike). */
export function isAllowedWhatsappTester(phone: string): boolean {
    const last10 = phone.replace(/\D/g, "").slice(-10);
    return env.whatsappAssistantTestPhones.length === 0 || env.whatsappAssistantTestPhones.includes(last10);
}

/**
 * Whether this number has sent too many messages to be answered. Sends one
 * notice when the limit is first crossed, then stays silent.
 */
export async function isOverMessageLimit(phone: string, now: Date): Promise<boolean> {
    // This message is already logged in whatsapp_inbound, so it counts.
    const [lastHour, lastDay] = await Promise.all([
        WhatsappInbound.countDocuments({ phone, createdAt: { $gte: new Date(now.getTime() - HOUR) } }),
        WhatsappInbound.countDocuments({ phone, createdAt: { $gte: new Date(now.getTime() - 24 * HOUR) } })
    ]);
    if (lastHour <= MAX_PER_HOUR && lastDay <= MAX_PER_DAY) return false;
    if (lastHour === MAX_PER_HOUR + 1 || lastDay === MAX_PER_DAY + 1) await sendMsg91WaText(phone, LIMIT_REPLY);
    logger.warn(`WhatsApp: ${phone} over the message limit (${lastHour}/h, ${lastDay}/day)`);
    return true;
}

export async function handleStudentMessage(phone: string, text: string, now: Date = new Date()): Promise<void> {
    try {
        if (!(await isAutomationEnabled("whatsapp_assistant"))) return;
        if (!isAllowedWhatsappTester(phone)) return;
        if (await isOverMessageLimit(phone, now)) return;

        const conversation: any = await WhatsappConversation.findOneAndUpdate(
            { phone }, { $setOnInsert: { phone } }, { upsert: true, new: true }
        ).lean();

        if (conversation.needs_human_until && new Date(conversation.needs_human_until) > now) {
            // A person is answering; keep the message for them, say nothing.
            await pushTurns(phone, null, [{ role: "user", text: text.slice(0, 4000), at: now }]);
            return;
        }

        const lookup: any = await aiRepository.findStudentByAnyPhone(phone);
        if (!lookup?.success || !lookup.data?.studentId) {
            await reply(phone, null, text, UNKNOWN_REPLY(), now);
            return;
        }
        const studentId: string = lookup.data.studentId;
        const name: string = (lookup.data.first_name || "").trim() || "there";

        if (!text.trim()) {
            await reply(phone, studentId, text, NON_TEXT_REPLY, now);
            return;
        }

        // A change she was asked to confirm: YES applies it, anything else drops it.
        const pending = conversation.pending_update;
        if (pending && new Date(pending.expires_at) > now) {
            await WhatsappConversation.updateOne({ phone }, { $set: { pending_update: null } });
            if (YES.test(text.trim())) {
                const set: Record<string, unknown> = {};
                if (pending.due_date) {
                    set.due_date = pending.due_date;
                    set.current_pregnancy_week = weekFromDueDate(new Date(pending.due_date), now);
                }
                if (pending.pregnancy_stage) set.pregnancy_stage = pending.pregnancy_stage;
                if (pending.trimester) set.trimester = pending.trimester;
                if (pending.pregnancy_stage && pending.pregnancy_stage !== "Pregnant") set.trimester = undefined;
                await Profile.updateOne({ _id: studentId }, { $set: set }, { runValidators: true });
                logger.info(`Assistant: ${phone} confirmed a profile change: ${Object.keys(set).join(", ")}`);
                const due = pending.due_date ? ` Your due date is now ${formatIstDate(new Date(pending.due_date))}.` : "";
                await reply(phone, studentId, text, `Done ✅ I've updated your details.${due}`, now, ["confirm_update"]);
                return;
            }
        }

        if (isMedicalConcern(text)) {
            await handOver(phone, name, `Medical: "${text.slice(0, 150)}"`, now);
            await reply(phone, studentId, text, `${MEDICAL_REPLY}\n${supportLine()}`, now, ["medical_gate"]);
            return;
        }

        const messages: ChatMessage[] = [
            { role: "system", content: systemPrompt(name, now) },
            ...(conversation.turns ?? []).slice(-HISTORY_TURNS).map((t: IConversationTurn) => ({
                role: t.role, content: t.text
            }) as ChatMessage),
            { role: "user", content: text }
        ];
        const ctx: ToolContext = { studentId, phone, now };
        const allowedUrls = new Set<string>([portalUrl()]);
        const toolsUsed: string[] = [];
        let handover: { reason: string } | null = null;
        let proposed: ToolOutcome["proposedUpdate"] | null = null;
        let answer: string | null = null;
        const deadline = Date.now() + TIME_BUDGET_MS;

        try {
            for (let round = 0; round <= MAX_TOOL_ROUNDS; round++) {
                const remaining = deadline - Date.now();
                if (remaining <= 0) break;
                // The last round is offered no tools, so it has to answer.
                const message = await callChatModel(messages, round < MAX_TOOL_ROUNDS ? TOOL_DEFINITIONS : [], remaining, env.whatsappStudentAssistantModel);
                if (!message.tool_calls?.length) {
                    answer = toWhatsAppText(message.content ?? "") || null;
                    break;
                }
                messages.push({ role: "assistant", content: message.content ?? null, tool_calls: message.tool_calls });
                for (const call of message.tool_calls) {
                    const outcome = await runTool(call.function.name, call.function.arguments, ctx);
                    toolsUsed.push(call.function.name);
                    const content = JSON.stringify(outcome.result);
                    extractUrls(content).forEach((u) => allowedUrls.add(u));
                    if (outcome.handover) handover = outcome.handover;
                    if (outcome.proposedUpdate) proposed = outcome.proposedUpdate;
                    messages.push({ role: "tool", tool_call_id: call.id, content });
                }
            }
        } catch (error: any) {
            logger.error(`Assistant: model call failed for ${phone}: ${error?.message ?? error}`);
        }

        if (!answer || !isSafeReply(answer, allowedUrls)) {
            if (answer) logger.warn(`Assistant: reply to ${phone} failed the safety check and was replaced: ${answer.slice(0, 300)}`);
            answer = handover
                ? `I've passed your message to our team 🙏 ${supportLine()}`
                : FALLBACK();
        }
        // A handover always carries the number to call.
        if (handover && !answer.includes(supportPhone())) answer = `${answer}\n\n${supportLine()}`;
        if (answer.length > 1000) answer = `${answer.slice(0, 990).trimEnd()}…`;

        if (handover) await handOver(phone, name, handover.reason, now);
        if (proposed) {
            const { summary: _summary, ...fields } = proposed;
            await WhatsappConversation.updateOne(
                { phone },
                { $set: { pending_update: { ...fields, expires_at: new Date(now.getTime() + PENDING_UPDATE_MS) } } }
            );
        }
        await reply(phone, studentId, text, answer, now, toolsUsed);
    } catch (error: any) {
        logger.error(`Assistant: failed handling a message from ${phone}: ${error?.message ?? error}`);
    }
}
