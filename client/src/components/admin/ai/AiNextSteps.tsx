import { Bot, ArrowRight } from "lucide-react";
import type { ChatMessage } from "@/hooks/useAdminAi";

interface AiNextStepsProps {
  message: ChatMessage;
  onSelect: (prompt: string) => void;
  disabled?: boolean;
}

export default function AiNextSteps({ message, onSelect, disabled }: AiNextStepsProps) {
  const { nextSteps } = message;
  if (!nextSteps || nextSteps.length === 0) return null;

  return (
    <div className="flex gap-2 mb-3 justify-start">
      <div className="flex-shrink-0 w-7 h-7 rounded-full bg-primary/10 flex items-center justify-center mt-0.5">
        <Bot className="h-4 w-4 text-primary" />
      </div>

      <div className="max-w-[85%] space-y-2">
        <p className="text-sm text-muted-foreground">{message.content}</p>
        <div className="flex flex-wrap gap-1.5">
          {nextSteps.map((step, i) => (
            <button
              key={i}
              onClick={() => onSelect(step.prompt)}
              disabled={disabled}
              className="inline-flex items-center gap-1 rounded-full border bg-background px-3 py-1.5 text-xs font-medium text-foreground hover:bg-primary/5 hover:border-primary/30 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <ArrowRight className="h-3 w-3 text-primary" />
              {step.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
