import { useState, useCallback, useRef } from "react";
import { API_BASE_URL } from "@/lib/api-config";
import { fetchWithCredentials } from "@/lib/utils";

export type MessageType = "user" | "assistant" | "action_card" | "result" | "form" | "next_steps" | "error" | "disambiguation";

export type ActionCardStatus = "pending" | "confirmed" | "cancelled" | "executing";

export interface ActionData {
  actionId: string;
  operation: string;
  endpoint: { method: string; path: string };
  params: Record<string, unknown>;
  description: string;
}

export interface FieldSchema {
  label: string;
  type: string;
  placeholder?: string;
  value?: string;
  optional?: boolean;
  showWhen?: { field: string; value: string | string[] };
}

export interface FormData {
  fieldSchema: FieldSchema[];
  providedParams: Record<string, unknown>;
  endpointKey: string;
  operation: string;
  matchedService: string;
  originalQuestion: string;
}

export interface NextStep {
  label: string;
  prompt: string;
}

export interface DisambiguationData {
  actionId: string;
  field: string;
  candidates: { id: string; label: string }[];
}

export interface ChatMessage {
  id: string;
  type: MessageType;
  content: string;
  timestamp: Date;
  action?: ActionData;
  actionStatus?: ActionCardStatus;
  missingFields?: string[];
  matchedService?: string;
  formData?: FormData;
  formSubmitted?: boolean;
  nextSteps?: NextStep[];
  disambiguationData?: DisambiguationData;
  disambiguationResolved?: boolean;
}

let msgCounter = 0;
const nextId = () => `msg-${Date.now()}-${++msgCounter}`;

export function useAdminAi() {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const pendingAutoPromptRef = useRef<string | null>(null);

  const addMessage = useCallback((msg: Omit<ChatMessage, "id" | "timestamp">) => {
    const full: ChatMessage = { ...msg, id: nextId(), timestamp: new Date() };
    setMessages((prev) => [...prev, full]);
    return full.id;
  }, []);

  const updateMessage = useCallback((id: string, patch: Partial<ChatMessage>) => {
    setMessages((prev) => prev.map((m) => (m.id === id ? { ...m, ...patch } : m)));
  }, []);

  const handleExecutionResponse = useCallback(
    (res: Response, json: any, data: any, messageId: string) => {
      if (data?.disambiguation) {
        updateMessage(messageId, { actionStatus: "confirmed" });
        addMessage({
          type: "disambiguation",
          content: data.answer || "Multiple matches found. Please select one:",
          matchedService: data.matched_service,
          disambiguationData: {
            actionId: data.disambiguation.actionId,
            field: data.disambiguation.field,
            candidates: data.disambiguation.candidates,
          },
        });
        return;
      }

      if (!res.ok) {
        updateMessage(messageId, { actionStatus: "pending" });
        addMessage({
          type: "error",
          content: data?.answer || json.message || "Action execution failed.",
          matchedService: data?.matched_service,
        });
        return;
      }

      updateMessage(messageId, { actionStatus: "confirmed" });

      addMessage({
        type: "result",
        content: data?.answer || json.message || "Action completed.",
        matchedService: data?.matched_service,
      });

      if (data?.auto_next_prompt) {
        pendingAutoPromptRef.current = data.auto_next_prompt;
      } else if (data?.next_steps && data.next_steps.length > 0) {
        addMessage({
          type: "next_steps",
          content: "What would you like to do next?",
          nextSteps: data.next_steps,
        });
      }
    },
    [addMessage, updateMessage],
  );

  const sendMessage = useCallback(
    async (text: string) => {
      const trimmed = text.trim();
      if (!trimmed || isLoading) return;

      addMessage({ type: "user", content: trimmed });
      setIsLoading(true);

      try {
        const res = await fetchWithCredentials(`${API_BASE_URL}/ai/admin/ask`, {
          method: "POST",
          body: JSON.stringify({ question: trimmed }),
        });

        const json = await res.json();
        const data = json.data;

        if (!res.ok || !data) {
          addMessage({
            type: "assistant",
            content: json.message || "Something went wrong. Please try again.",
          });
          return;
        }

        if (data.type === "action_plan") {
          addMessage({
            type: "action_card",
            content: data.action.description,
            action: data.action,
            actionStatus: "pending",
            matchedService: data.matched_service,
          });
        } else if (data.type === "clarification" && data.field_schema?.length > 0) {
          addMessage({
            type: "form",
            content: data.message,
            missingFields: data.missing_fields,
            matchedService: data.matched_service,
            formData: {
              fieldSchema: data.field_schema,
              providedParams: data.provided_params || {},
              endpointKey: data.endpoint_key || "",
              operation: data.operation || "",
              matchedService: data.matched_service || "",
              originalQuestion: trimmed,
            },
          });
        } else if (data.type === "clarification") {
          addMessage({
            type: "assistant",
            content: data.message,
            missingFields: data.missing_fields,
            matchedService: data.matched_service,
          });
        } else {
          addMessage({
            type: "assistant",
            content: data.answer || data.message || "Done.",
            matchedService: data.matched_service,
          });
        }
      } catch (err: any) {
        if (err.name !== "AbortError") {
          addMessage({
            type: "assistant",
            content: "Network error. Please check your connection and try again.",
          });
        }
      } finally {
        setIsLoading(false);
      }
    },
    [isLoading, addMessage],
  );

  const submitForm = useCallback(
    async (messageId: string, formValues: Record<string, string>, formData: FormData) => {
      updateMessage(messageId, { formSubmitted: true });

      const normalizeKey = (label: string) =>
        label.toLowerCase().replace(/[^a-z0-9]/g, "_").replace(/_+/g, "_");

      const mergedParams: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(formData.providedParams)) {
        if (v !== undefined && v !== "") mergedParams[normalizeKey(k)] = v;
      }
      for (const field of formData.fieldSchema) {
        const key = normalizeKey(field.label);
        const val = formValues[field.label];
        if (val !== undefined && val !== "") {
          mergedParams[key] = field.type === "number" ? Number(val) : val;
        }
      }

      const allParts: string[] = [];
      for (const [k, v] of Object.entries(mergedParams)) {
        if (v !== undefined && v !== "") {
          const label = k.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
          allParts.push(`${label}: ${v}`);
        }
      }
      const naturalLang = allParts.join(", ");

      const fullQuestion = `${formData.originalQuestion}. Details: ${naturalLang}`;

      addMessage({ type: "user", content: naturalLang });
      setIsLoading(true);

      try {
        const res = await fetchWithCredentials(`${API_BASE_URL}/ai/admin/ask`, {
          method: "POST",
          body: JSON.stringify({
            question: fullQuestion,
            form_context: formData.endpointKey
              ? {
                  provided_params: mergedParams,
                  endpoint_key: formData.endpointKey,
                  operation: formData.operation,
                  matched_service: formData.matchedService,
                }
              : undefined,
          }),
        });

        const json = await res.json();
        const data = json.data;

        if (!res.ok || !data) {
          addMessage({
            type: "assistant",
            content: json.message || "Something went wrong. Please try again.",
          });
          return;
        }

        if (data.type === "action_plan") {
          addMessage({
            type: "action_card",
            content: data.action.description,
            action: data.action,
            actionStatus: "pending",
            matchedService: data.matched_service,
          });
        } else if (data.type === "clarification" && data.field_schema?.length > 0) {
          addMessage({
            type: "form",
            content: data.message,
            missingFields: data.missing_fields,
            matchedService: data.matched_service,
            formData: {
              fieldSchema: data.field_schema,
              providedParams: data.provided_params || {},
              endpointKey: data.endpoint_key || "",
              operation: data.operation || "",
              matchedService: data.matched_service || "",
              originalQuestion: formData.originalQuestion,
            },
          });
        } else {
          addMessage({
            type: "assistant",
            content: data.answer || data.message || "Done.",
            matchedService: data.matched_service,
          });
        }
      } catch {
        addMessage({
          type: "assistant",
          content: "Failed to submit. Please try again.",
        });
      } finally {
        setIsLoading(false);
      }
    },
    [addMessage, updateMessage],
  );

  const processAutoPrompt = useCallback(() => {
    const prompt = pendingAutoPromptRef.current;
    if (!prompt) return;
    pendingAutoPromptRef.current = null;
    setTimeout(() => sendMessage(prompt), 300);
  }, [sendMessage]);

  const confirmAction = useCallback(
    async (messageId: string, actionId: string) => {
      updateMessage(messageId, { actionStatus: "executing" });
      setIsLoading(true);

      try {
        const res = await fetchWithCredentials(`${API_BASE_URL}/ai/admin/execute`, {
          method: "POST",
          body: JSON.stringify({ actionId }),
        });

        const json = await res.json();
        const data = json.data;

        handleExecutionResponse(res, json, data, messageId);
      } catch {
        updateMessage(messageId, { actionStatus: "pending" });
        addMessage({
          type: "assistant",
          content: "Failed to execute the action. Please try again.",
        });
      } finally {
        setIsLoading(false);
        processAutoPrompt();
      }
    },
    [addMessage, updateMessage, handleExecutionResponse, processAutoPrompt],
  );

  const selectDisambiguation = useCallback(
    async (messageId: string, disambiguationData: DisambiguationData, selectedId: string, selectedLabel: string) => {
      updateMessage(messageId, { disambiguationResolved: true });
      addMessage({ type: "user", content: selectedLabel });
      setIsLoading(true);

      try {
        const res = await fetchWithCredentials(`${API_BASE_URL}/ai/admin/disambiguate`, {
          method: "POST",
          body: JSON.stringify({
            actionId: disambiguationData.actionId,
            field: disambiguationData.field,
            selectedId,
          }),
        });

        const json = await res.json();
        const data = json.data;

        const fakeCardId = nextId();
        setMessages((prev) => [...prev, {
          id: fakeCardId,
          type: "action_card" as MessageType,
          content: "",
          timestamp: new Date(),
          actionStatus: "confirmed" as ActionCardStatus,
        }]);

        handleExecutionResponse(res, json, data, fakeCardId);
      } catch {
        addMessage({
          type: "assistant",
          content: "Failed to complete. Please try again.",
        });
      } finally {
        setIsLoading(false);
        processAutoPrompt();
      }
    },
    [addMessage, updateMessage, handleExecutionResponse, processAutoPrompt],
  );

  const cancelAction = useCallback(
    (messageId: string) => {
      updateMessage(messageId, { actionStatus: "cancelled" });
      addMessage({ type: "assistant", content: "Action cancelled." });
    },
    [addMessage, updateMessage],
  );

  const clearMessages = useCallback(() => {
    setMessages([]);
  }, []);

  return {
    messages,
    isLoading,
    sendMessage,
    submitForm,
    confirmAction,
    cancelAction,
    selectDisambiguation,
    clearMessages,
  };
}
