import { useState } from "react";
import { Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import AiChatPanel from "./AiChatPanel";
import { useAdminAi } from "@/hooks/useAdminAi";

export default function AiChatBubble() {
  const [open, setOpen] = useState(false);
  const hook = useAdminAi();

  return (
    <>
      <AiChatPanel open={open} onClose={() => setOpen(false)} hook={hook} />

      <Button
        onClick={() => setOpen((prev) => !prev)}
        size="icon"
        className="fixed bottom-6 right-6 z-50 h-12 w-12 rounded-full shadow-lg hover:shadow-xl transition-all duration-200"
      >
        <Sparkles className={`h-5 w-5 ${open ? "rotate-45" : ""} transition-transform`} />
      </Button>
    </>
  );
}
