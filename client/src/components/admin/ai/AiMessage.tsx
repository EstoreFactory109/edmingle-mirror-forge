import { cn } from "@/lib/utils";
import type { ChatMessage } from "@/hooks/useAdminAi";
import { Bot, User, AlertCircle } from "lucide-react";

interface AiMessageProps {
  message: ChatMessage;
}

export default function AiMessage({ message }: AiMessageProps) {
  const isUser = message.type === "user";
  const isResult = message.type === "result";
  const isError = message.type === "error";

  return (
    <div className={cn("flex gap-2 mb-3", isUser ? "justify-end" : "justify-start")}>
      {!isUser && (
        <div className={cn(
          "flex-shrink-0 w-7 h-7 rounded-full flex items-center justify-center mt-0.5",
          isError ? "bg-red-100" : "bg-primary/10",
        )}>
          {isError ? (
            <AlertCircle className="h-4 w-4 text-red-600" />
          ) : (
            <Bot className="h-4 w-4 text-primary" />
          )}
        </div>
      )}

      <div
        className={cn(
          "max-w-[80%] rounded-xl px-3 py-2 text-sm leading-relaxed",
          isUser
            ? "bg-primary text-primary-foreground"
            : isError
              ? "bg-red-50 text-red-800 border border-red-200"
              : isResult
                ? "bg-green-50 text-green-900 border border-green-200"
                : "bg-muted text-foreground",
        )}
      >
        <MessageContent content={message.content} />

        {message.matchedService && !isUser && (
          <p className="text-[10px] mt-1.5 opacity-50">{message.matchedService}</p>
        )}
      </div>

      {isUser && (
        <div className="flex-shrink-0 w-7 h-7 rounded-full bg-primary flex items-center justify-center mt-0.5">
          <User className="h-4 w-4 text-primary-foreground" />
        </div>
      )}
    </div>
  );
}

function MessageContent({ content }: { content: string }) {
  const parts = content.split(/(\*\*[^*]+\*\*)/g);
  return (
    <>
      {parts.map((part, i) => {
        if (part.startsWith("**") && part.endsWith("**")) {
          return <strong key={i}>{part.slice(2, -2)}</strong>;
        }
        return <span key={i}>{part}</span>;
      })}
    </>
  );
}
