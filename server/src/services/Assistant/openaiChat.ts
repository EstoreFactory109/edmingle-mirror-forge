import axios from "axios";
import { env } from "@/config/configurations";

/**
 * One OpenAI chat-completions call with tools. Its own module so tests replace
 * it with scripted replies; same axios style as services/ai/ai.service.ts.
 */
export interface ChatMessage {
    role: "system" | "user" | "assistant" | "tool";
    content: string | null;
    tool_calls?: { id: string; type: "function"; function: { name: string; arguments: string } }[];
    tool_call_id?: string;
}

export async function callChatModel(
    messages: ChatMessage[],
    tools: readonly unknown[],
    timeoutMs: number,
    model: string = env.whatsappAssistantModel
): Promise<ChatMessage> {
    if (!env.openaiApiKey) throw new Error("OPENAI_API_KEY is not set");
    const response = await axios.post(
        "https://api.openai.com/v1/chat/completions",
        {
            model, temperature: 0.2, messages,
            // OpenAI rejects an empty tools list, and tool_choice without tools.
            ...(tools.length > 0 ? { tools, tool_choice: "auto" } : {})
        },
        { headers: { Authorization: `Bearer ${env.openaiApiKey}`, "Content-Type": "application/json" }, timeout: timeoutMs }
    );
    const message = response?.data?.choices?.[0]?.message;
    if (!message) throw new Error("OpenAI returned no message");
    return message as ChatMessage;
}
