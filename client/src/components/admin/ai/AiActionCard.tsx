import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Check, X, Loader2, Bot } from "lucide-react";
import type { ChatMessage } from "@/hooks/useAdminAi";
import { cn } from "@/lib/utils";

interface AiActionCardProps {
  message: ChatMessage;
  onConfirm: (messageId: string, actionId: string) => void;
  onCancel: (messageId: string) => void;
}

const operationColors: Record<string, string> = {
  create: "bg-green-100 text-green-800 border-green-300",
  update: "bg-blue-100 text-blue-800 border-blue-300",
  delete: "bg-red-100 text-red-800 border-red-300",
  trigger: "bg-amber-100 text-amber-800 border-amber-300",
};

export default function AiActionCard({ message, onConfirm, onCancel }: AiActionCardProps) {
  const { action, actionStatus } = message;
  if (!action) return null;

  const isPending = actionStatus === "pending";
  const isExecuting = actionStatus === "executing";
  const isConfirmed = actionStatus === "confirmed";
  const isCancelled = actionStatus === "cancelled";

  const colorClass =
    operationColors[action.operation.toLowerCase()] || "bg-gray-100 text-gray-800 border-gray-300";

  return (
    <div className="flex gap-2 mb-3 justify-start">
      <div className="flex-shrink-0 w-7 h-7 rounded-full bg-primary/10 flex items-center justify-center mt-0.5">
        <Bot className="h-4 w-4 text-primary" />
      </div>

      <div className="max-w-[85%] rounded-xl border bg-card p-3 shadow-sm text-sm">
        <div className="flex items-center gap-2 mb-2">
          <Badge variant="outline" className={cn("text-[11px] font-medium", colorClass)}>
            {action.operation.toUpperCase()}
          </Badge>
          {message.matchedService && (
            <span className="text-[11px] text-muted-foreground">{message.matchedService}</span>
          )}
        </div>

        <p className="text-sm font-medium mb-2">{action.description}</p>

        {Object.keys(action.params).length > 0 && (
          <div className="bg-muted/50 rounded-lg p-2 mb-2 space-y-1">
            {Object.entries(action.params).map(([key, value]) => (
              <div key={key} className="flex text-xs">
                <span className="text-muted-foreground min-w-[90px]">{key}:</span>
                <span className="font-medium break-all">
                  {typeof value === "object" ? JSON.stringify(value) : String(value)}
                </span>
              </div>
            ))}
          </div>
        )}

        {isPending && (
          <div className="flex gap-2 mt-2">
            <Button
              size="sm"
              className="h-7 text-xs"
              onClick={() => onConfirm(message.id, action.actionId)}
            >
              <Check className="h-3 w-3 mr-1" />
              Confirm
            </Button>
            <Button
              size="sm"
              variant="ghost"
              className="h-7 text-xs"
              onClick={() => onCancel(message.id)}
            >
              <X className="h-3 w-3 mr-1" />
              Cancel
            </Button>
          </div>
        )}

        {isExecuting && (
          <div className="flex items-center gap-2 mt-2 text-xs text-muted-foreground">
            <Loader2 className="h-3 w-3 animate-spin" />
            Executing...
          </div>
        )}

        {isConfirmed && (
          <div className="flex items-center gap-2 mt-2 text-xs text-green-600">
            <Check className="h-3 w-3" />
            Executed
          </div>
        )}

        {isCancelled && (
          <div className="flex items-center gap-2 mt-2 text-xs text-muted-foreground">
            <X className="h-3 w-3" />
            Cancelled
          </div>
        )}
      </div>
    </div>
  );
}
