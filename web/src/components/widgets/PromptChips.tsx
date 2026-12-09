import { m } from "motion/react";

const PROMPTS = ["What's on today?", "Set a 10 minute timer", "Play something calm"];

export default function PromptChips({ onAsk }: { onAsk: (text: string) => void }) {
  return (
    <div className="flex flex-wrap gap-2">
      {PROMPTS.map((p) => (
        <m.button key={p} whileTap={{ scale: 0.95 }} onClick={() => onAsk(p)} className="min-h-10 rounded-full bg-surface/75 px-4 py-2 text-left text-[14px]">
          {p}
        </m.button>
      ))}
    </div>
  );
}
