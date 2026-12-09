import { m } from "motion/react";

const PROMPTS = ["What's on today?", "Set a 10 minute timer", "Play something calm"];

export default function PromptChips({ onAsk }: { onAsk: (text: string) => void }) {
  return (
    <div className="no-scrollbar -mx-2 flex gap-2 overflow-x-auto px-2">
      {PROMPTS.map((p) => (
        <m.button key={p} whileTap={{ scale: 0.95 }} onClick={() => onAsk(p)}
          className="h-10 shrink-0 rounded-full bg-surface/75 px-4 text-[14px]">
          {p}
        </m.button>
      ))}
    </div>
  );
}
