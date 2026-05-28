import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Bot, Send, X } from "lucide-react";
import type { ChatMessage, FormData } from "@/hooks/useAdminAi";

interface AiFormCardProps {
  message: ChatMessage;
  onSubmit: (messageId: string, values: Record<string, string>, formData: FormData) => void;
  onCancel: (messageId: string) => void;
  disabled?: boolean;
}

export default function AiFormCard({ message, onSubmit, onCancel, disabled }: AiFormCardProps) {
  const { formData, formSubmitted } = message;
  if (!formData) return null;

  const [values, setValues] = useState<Record<string, string>>(() => {
    const initial: Record<string, string> = {};
    for (const field of formData.fieldSchema) {
      initial[field.label] = field.value || "";
    }
    return initial;
  });

  const handleChange = (label: string, val: string) => {
    setValues((prev) => {
      const next = { ...prev, [label]: val };
      for (const f of formData.fieldSchema) {
        if (f.showWhen?.field === label) {
          const match = Array.isArray(f.showWhen.value)
            ? f.showWhen.value.includes(val)
            : val === f.showWhen.value;
          if (!match) next[f.label] = "";
        }
      }
      return next;
    });
  };

  const isFieldVisible = (field: typeof formData.fieldSchema[0]): boolean => {
    if (!field.showWhen) return true;
    const depVal = values[field.showWhen.field] || "";
    if (Array.isArray(field.showWhen.value)) {
      return field.showWhen.value.includes(depVal);
    }
    return depVal === field.showWhen.value;
  };

  const visibleFields = formData.fieldSchema.filter(isFieldVisible);

  const allRequiredFilled = visibleFields
    .filter((f) => !f.optional)
    .every((f) => {
      const val = values[f.label];
      return val !== undefined && val.trim() !== "";
    });

  if (formSubmitted) {
    return (
      <div className="flex gap-2 mb-3 justify-start">
        <div className="flex-shrink-0 w-7 h-7 rounded-full bg-primary/10 flex items-center justify-center mt-0.5">
          <Bot className="h-4 w-4 text-primary" />
        </div>
        <div className="max-w-[85%] rounded-xl border bg-muted/30 p-3 text-sm text-muted-foreground">
          Form submitted.
        </div>
      </div>
    );
  }

  return (
    <div className="flex gap-2 mb-3 justify-start">
      <div className="flex-shrink-0 w-7 h-7 rounded-full bg-primary/10 flex items-center justify-center mt-0.5">
        <Bot className="h-4 w-4 text-primary" />
      </div>

      <div className="max-w-[85%] rounded-xl border bg-card p-3 shadow-sm text-sm space-y-3">
        <p className="text-sm font-medium">{message.content}</p>

        <div className="space-y-2.5">
          {visibleFields.map((field) => (
            <div key={field.label} className="space-y-1">
              <Label className="text-xs font-medium text-foreground">
                {field.label} {!field.optional && <span className="text-red-500">*</span>}
              </Label>
              {field.type === "textarea" ? (
                <textarea
                  className="w-full min-h-[60px] rounded-md border bg-background px-2.5 py-1.5 text-xs outline-none focus:ring-1 focus:ring-primary resize-y"
                  placeholder={field.placeholder}
                  value={values[field.label] || ""}
                  onChange={(e) => handleChange(field.label, e.target.value)}
                  disabled={disabled}
                />
              ) : field.type.startsWith("select:") ? (
                <select
                  className="w-full h-8 rounded-md border bg-background px-2 text-xs outline-none focus:ring-1 focus:ring-primary"
                  value={values[field.label] || ""}
                  onChange={(e) => handleChange(field.label, e.target.value)}
                  disabled={disabled}
                >
                  <option value="">Select...</option>
                  {field.type.slice(7).split(",").map((opt) => (
                    <option key={opt} value={opt}>{opt.charAt(0).toUpperCase() + opt.slice(1)}</option>
                  ))}
                </select>
              ) : (
                <Input
                  type={field.type === "number" ? "number" : field.type === "date" ? "date" : "text"}
                  className="h-8 text-xs"
                  placeholder={field.placeholder}
                  value={values[field.label] || ""}
                  onChange={(e) => handleChange(field.label, e.target.value)}
                  disabled={disabled}
                />
              )}
            </div>
          ))}
        </div>

        <div className="flex gap-2 pt-1">
          <Button
            size="sm"
            className="h-7 text-xs"
            disabled={!allRequiredFilled || disabled}
            onClick={() => {
              const visibleLabels = new Set(visibleFields.map((f) => f.label));
              const filtered: Record<string, string> = {};
              for (const [k, v] of Object.entries(values)) {
                if (visibleLabels.has(k)) filtered[k] = v;
              }
              onSubmit(message.id, filtered, formData);
            }}
          >
            <Send className="h-3 w-3 mr-1" />
            Submit
          </Button>
          <Button
            size="sm"
            variant="ghost"
            className="h-7 text-xs"
            disabled={disabled}
            onClick={() => onCancel(message.id)}
          >
            <X className="h-3 w-3 mr-1" />
            Cancel
          </Button>
        </div>

        {message.matchedService && (
          <p className="text-[10px] opacity-50">{message.matchedService}</p>
        )}
      </div>
    </div>
  );
}
