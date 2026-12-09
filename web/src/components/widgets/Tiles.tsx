import { AnimatePresence, m } from "motion/react";
import { SquareTerminal, Zap } from "lucide-react";
import { useBattery } from "../../useOrb";
import Orb from "../Orb";

/** Small widgets are equal tiles so the grid always fits the screen width. */
export const tile = "flex h-full min-h-[76px] min-w-0 flex-col justify-between rounded-[22px] bg-surface/75 p-3 text-left";

export function ClockTile({ now }: { now: Date }) {
  return (
    <div className={tile}>
      <p className="text-[clamp(22px,6.5vw,28px)] font-medium leading-none tracking-[-0.02em] tabular-nums">
        {now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
      </p>
      <p className="truncate text-[12px] text-ink-soft">{now.toLocaleDateString([], { weekday: "short", day: "numeric", month: "short" })}</p>
    </div>
  );
}

export function BatteryTile() {
  const b = useBattery();
  const label = b.full ? "Full" : b.charging ? "Charging" : "Battery";
  return (
    <div className={tile} aria-label={`Battery ${b.level} percent, ${label.toLowerCase()}`}>
      <div className="flex items-center gap-1.5">
        <span className="text-[clamp(20px,6vw,26px)] font-medium leading-none tabular-nums">{b.level}%</span>
        {b.charging && <Zap className="h-4 w-4 fill-accent text-accent" aria-hidden />}
      </div>
      <div className="flex items-center gap-2">
        <span aria-hidden className="relative h-2.5 flex-1 overflow-hidden rounded-full bg-ink/10">
          <span className={`absolute inset-y-0 left-0 origin-left rounded-full transition-transform duration-700 ${b.level <= 15 && !b.charging ? "bg-red-500" : "bg-accent"}`}
            style={{ width: "100%", transform: `scaleX(${b.level / 100})` }} />
          {b.charging && !b.full && (
            <span className="absolute inset-y-0 left-0 overflow-hidden" style={{ width: `${b.level}%` }}>
              <span className="charge-sweep" />
            </span>
          )}
        </span>
        <span className="text-[12px] text-ink-soft">{label}</span>
      </div>
    </div>
  );
}

/** Only while the AI works or after it failed; the prompt bar already covers "ready". */
export function AiTile({ running, failed, steps, onOpen }: { running: boolean; failed: boolean; steps: number; onOpen: () => void }) {
  if (!running && !failed) return null;
  return (
    <m.button whileTap={{ scale: 0.96 }} onClick={onOpen} className={`${tile} ${running ? "!bg-ink text-paper" : ""}`}>
      <Orb size={28} busy={running} />
      <AnimatePresence mode="popLayout" initial={false}>
        <m.span key={running ? `w${steps}` : "failed"} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} className="block truncate text-[13px] font-medium">
          {running ? `Working…${steps ? ` ${steps} step${steps === 1 ? "" : "s"}` : ""}` : "That did not work. Tap to see why"}
        </m.span>
      </AnimatePresence>
    </m.button>
  );
}

export function TerminalTile({ onOpen }: { onOpen: () => void }) {
  return (
    <m.button whileTap={{ scale: 0.96 }} onClick={onOpen} className={tile} aria-label="Open Terminal">
      <SquareTerminal className="h-6 w-6 text-accent-deep" strokeWidth={1.8} />
      <span className="text-[13px] font-medium">Terminal</span>
    </m.button>
  );
}
