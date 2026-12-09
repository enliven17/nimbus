import { m } from "motion/react";
import { Check, Loader2 } from "lucide-react";
import { spring } from "../../lib/motion";
import { sortProviders } from "../../lib/pure";
import type { InstallStep, Provider } from "../../native";

interface Props {
  providers: Provider[];
  pending: string | null;
  step: InstallStep | null;
  onPick: (p: Provider) => void;
}

/** Every AI native offers, featured first, as compact pills. */
export default function ChooseAI({ providers, pending, step, onPick }: Props) {
  const busyStep = pending && step?.name === pending ? step.line : null;
  return (
    <div>
      <div className="flex flex-wrap gap-2">
        {sortProviders(providers.filter((p) => !p.download)).map((p, i) => {
          const busy = p.id === pending;
          return (
            <m.button key={p.id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ ...spring, delay: Math.min(i, 8) * 0.025 }}
              whileTap={{ scale: 0.96 }} disabled={!!pending} onClick={() => onPick(p)} aria-busy={busy}
              className={`flex h-10 items-center gap-1.5 rounded-full px-4 text-[14px] font-medium disabled:opacity-100 ${busy ? "bg-ink text-paper" : "glass"} ${pending && !busy ? "opacity-40" : ""}`}>
              {p.name}
              {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : p.connected ? <Check className="h-3.5 w-3.5 text-accent" strokeWidth={2.6} /> : null}
            </m.button>
          );
        })}
      </div>
      <p className="mt-3 min-h-5 truncate text-[13px] text-ink-soft">{busyStep ?? (pending ? "Starting sign in" : "Some open in the terminal to sign in.")}</p>
    </div>
  );
}
