import { List } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { ChatMessage } from "@/hooks/useAdminAi";

interface AiDisambiguationCardProps {
  message: ChatMessage;
  onSelect: (messageId: string, disambiguationData: NonNullable<ChatMessage["disambiguationData"]>, selectedId: string, selectedLabel: string) => void;
  disabled?: boolean;
}

export default function AiDisambiguationCard({ message, onSelect, disabled }: AiDisambiguationCardProps) {
  const { disambiguationData, disambiguationResolved } = message;
  if (!disambiguationData) return null;

  return (
    <div className="flex gap-2 mb-3 justify-start">
      <div className="flex-shrink-0 w-7 h-7 rounded-full bg-amber-100 flex items-center justify-center mt-0.5">
        <List className="h-4 w-4 text-amber-700" />
      </div>

      <div className="max-w-[85%] rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-sm">
        <p className="text-amber-900 mb-2 font-medium text-xs">{message.content}</p>

        <div className="flex flex-col gap-1.5">
          {disambiguationData.candidates.map((c) => (
            <Button
              key={c.id}
              variant="outline"
              size="sm"
              className="h-auto py-1.5 px-3 text-xs justify-start text-left font-normal whitespace-normal border-amber-200 hover:bg-amber-100 hover:border-amber-300"
              disabled={disabled || disambiguationResolved}
              onClick={() => onSelect(message.id, disambiguationData, c.id, c.label)}
            >
              {c.label}
            </Button>
          ))}
        </div>

        {disambiguationResolved && (
          <p className="text-[10px] text-amber-600 mt-2">Selection made</p>
        )}
      </div>
    </div>
  );
}
