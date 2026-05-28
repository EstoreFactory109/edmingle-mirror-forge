import { useState, useRef, useEffect, type KeyboardEvent } from "react";
import { X, Send, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import AiMessage from "./AiMessage";
import AiActionCard from "./AiActionCard";
import AiFormCard from "./AiFormCard";
import AiNextSteps from "./AiNextSteps";
import AiDisambiguationCard from "./AiDisambiguationCard";
import type { useAdminAi } from "@/hooks/useAdminAi";

type AiHookReturn = ReturnType<typeof useAdminAi>;

interface AiChatPanelProps {
  open: boolean;
  onClose: () => void;
  hook: AiHookReturn;
}

export default function AiChatPanel({ open, onClose, hook }: AiChatPanelProps) {
  const { messages, isLoading, sendMessage, submitForm, confirmAction, cancelAction, selectDisambiguation, clearMessages } = hook;
  const [input, setInput] = useState("");
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages]);

  const handleSend = () => {
    if (!input.trim()) return;
    sendMessage(input);
    setInput("");
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  if (!open) return null;

  return (
    <div className="fixed bottom-20 right-6 z-50 w-[400px] h-[520px] flex flex-col rounded-2xl border bg-background shadow-2xl overflow-hidden animate-in slide-in-from-bottom-4 duration-200">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b bg-primary/5">
        <div className="flex items-center gap-2">
          <div className="h-2 w-2 rounded-full bg-green-500" />
          <h3 className="font-semibold text-sm">pmate AI</h3>
          <span className="text-[10px] text-muted-foreground">Admin Assistant</span>
        </div>
        <div className="flex items-center gap-1">
          <Button
            variant="ghost"
            size="icon"
            className="h-7 w-7"
            onClick={clearMessages}
            title="Clear chat"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </Button>
          <Button variant="ghost" size="icon" className="h-7 w-7" onClick={onClose}>
            <X className="h-4 w-4" />
          </Button>
        </div>
      </div>

      {/* Messages */}
      <ScrollArea className="flex-1 px-3 py-3" ref={scrollRef as any}>
        <div ref={scrollRef}>
          {messages.length === 0 && (
            <div className="flex flex-col items-center justify-center h-full text-center py-16 px-4">
              <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center mb-3">
                <span className="text-xl">✨</span>
              </div>
              <h4 className="font-medium text-sm mb-1">Hi! I'm pmate AI</h4>
              <p className="text-xs text-muted-foreground leading-relaxed max-w-[260px]">
                I can help you manage courses, batches, enrollments, students, and more. Just type
                what you need!
              </p>
            </div>
          )}

          {messages.map((msg) =>
            msg.type === "action_card" ? (
              <AiActionCard
                key={msg.id}
                message={msg}
                onConfirm={confirmAction}
                onCancel={cancelAction}
              />
            ) : msg.type === "form" ? (
              <AiFormCard
                key={msg.id}
                message={msg}
                onSubmit={submitForm}
                onCancel={(id) => {
                  cancelAction(id);
                }}
                disabled={isLoading}
              />
            ) : msg.type === "disambiguation" ? (
              <AiDisambiguationCard
                key={msg.id}
                message={msg}
                onSelect={selectDisambiguation}
                disabled={isLoading}
              />
            ) : msg.type === "next_steps" ? (
              <AiNextSteps
                key={msg.id}
                message={msg}
                onSelect={sendMessage}
                disabled={isLoading}
              />
            ) : (
              <AiMessage key={msg.id} message={msg} />
            ),
          )}

          {isLoading && (
            <div className="flex gap-2 mb-3 justify-start">
              <div className="flex-shrink-0 w-7 h-7 rounded-full bg-primary/10 flex items-center justify-center">
                <span className="block h-4 w-4 rounded-full border-2 border-primary border-t-transparent animate-spin" />
              </div>
              <div className="bg-muted rounded-xl px-3 py-2 text-sm text-muted-foreground">
                Thinking...
              </div>
            </div>
          )}
        </div>
      </ScrollArea>

      {/* Input */}
      <div className="border-t px-3 py-2.5 flex items-center gap-2">
        <input
          ref={inputRef}
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Ask anything..."
          disabled={isLoading}
          className="flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground disabled:opacity-50"
        />
        <Button
          size="icon"
          className="h-8 w-8 rounded-lg"
          disabled={!input.trim() || isLoading}
          onClick={handleSend}
        >
          <Send className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
}
