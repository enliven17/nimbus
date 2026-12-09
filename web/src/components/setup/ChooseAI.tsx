import { m } from "motion/react";
import { Check, Loader2 } from "lucide-react";
import { spring } from "../../lib/motion";
import { sortProviders } from "../../lib/pure";
import ProviderLogo from "../ProviderLogo";
import type { InstallStep, Provider } from "../../native";

interface Props {
  providers: Provider[];
  pending: string | null;
  step: InstallStep | null;
  onPick: (p: Provider) => void;
}

/** Every AI native offers, featured first, as a two column grid. */
export default function ChooseAI({ providers, pending, step, onPick }: Props) {
  return (
    <div className="grid grid-cols-2 gap-2">
      {sortProviders(providers).map((p, i) => {
        const busy = p.id === pending;
        return (
          <m.button key={p.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ ...spring, delay: Math.min(i, 8) * 0.03 }}
            whileTap={{ scale: 0.97 }} disabled={!!pending} onClick={() => onPick(p)} aria-busy={busy}
            className={`glass flex min-h-[112px] flex-col rounded-[24px] p-3.5 text-left shadow-card disabled:opacity-100 ${busy ? "ring-2 ring-accent" : ""} ${pending && !busy ? "opacity-50" : ""}`}>
            <span className="flex items-start justify-between">
              <ProviderLogo id={p.id} name={p.name} />
              {busy ? <Loader2 className="h-4 w-4 animate-spin text-accent" /> : p.connected ? <Check className="h-4 w-4 text-accent" strokeWidth={2.4} /> : null}
            </span>
            <span className="mt-auto pt-3">
              <span className="block truncate text-[16px] font-medium">{p.name}</span>
              <span className="block truncate text-[12px] text-ink-soft">
                {busy && step?.name === p.id ? step.line ?? "Installing" : busy ? "Starting sign in" : p.connected ? "Connected" : p.maker}
              </span>
              {p.interactive && <span className="block truncate text-[11px] text-ink-faint">Opens in terminal</span>}
            </span>
          </m.button>
        );
      })}
    </div>
  );
}
