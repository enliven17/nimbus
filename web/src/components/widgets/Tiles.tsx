import { AnimatePresence, m } from "motion/react";
import { Zap } from "lucide-react";
import { useBattery } from "../../useOrb";
import Orb from "../Orb";

/** Small widgets are slim equal tiles, one line each, so the grid stays short and fits the width. */
export const tile = "flex h-full min-h-[52px] min-w-0 items-center gap-2 rounded-[18px] bg-surface/75 px-3 py-2 text-left";

export function ClockTile({ now }: { now: Date }) {
  return (
    <div className={tile}>
      <p className="text-[20px] font-medium leading-none tracking-[-0.02em] tabular-nums">
        {now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
      </p>
      <p className="min-w-0 truncate text-[12px] text-ink-soft">{now.toLocaleDateString([], { weekday: "short", day: "numeric", month: "short" })}</p>
    </div>
  );
}

export function BatteryTile() {
  const b = useBattery();
  const label = b.full ? "full" : b.charging ? "charging" : "";
  return (
    <div className={tile} aria-label={`Battery ${b.level} percent${label ? `, ${label}` : ""}`}>
      <span className="flex shrink-0 items-center gap-0.5 text-[17px] font-medium leading-none tabular-nums">
        {b.level}%
        {b.charging && <Zap className="h-3.5 w-3.5 fill-accent text-accent" aria-hidden />}
      </span>
      <span aria-hidden className="relative h-1.5 min-w-6 flex-1 overflow-hidden rounded-full bg-ink/10">
        <span className={`absolute inset-y-0 left-0 origin-left rounded-full transition-transform duration-700 ${b.level <= 15 && !b.charging ? "bg-red-500" : "bg-accent"}`}
          style={{ width: "100%", transform: `scaleX(${b.level / 100})` }} />
        {b.charging && !b.full && (
          <span className="absolute inset-y-0 left-0 overflow-hidden" style={{ width: `${b.level}%` }}>
            <span className="charge-sweep" />
          </span>
        )}
      </span>
    </div>
  );
}

/** Only while the AI works or after it failed; the prompt bar already covers "ready". */
export function AiTile({ running, failed, steps, onOpen }: { running: boolean; failed: boolean; steps: number; onOpen: () => void }) {
  if (!running && !failed) return null;
  return (
    <m.button whileTap={{ scale: 0.96 }} onClick={onOpen} className={`${tile} ${running ? "!bg-ink text-paper" : ""}`}>
      <Orb size={24} busy={running} />
      <AnimatePresence mode="popLayout" initial={false}>
        <m.span key={running ? `w${steps}` : "failed"} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} className="block truncate text-[13px] font-medium">
          {running ? `Working…${steps ? ` ${steps} step${steps === 1 ? "" : "s"}` : ""}` : "That did not work. Tap to see why"}
        </m.span>
      </AnimatePresence>
    </m.button>
  );
}
