import { AnimatePresence, m } from "motion/react";
import { BatteryCharging } from "lucide-react";
import { useBattery } from "../../useOrb";
import Orb from "../Orb";

const pill = "flex h-[52px] shrink-0 items-center gap-3 rounded-full";

export function ClockWidget({ now }: { now: Date }) {
  return (
    <div className={`${pill} bg-surface/75 pl-2 pr-4`}>
      <span className="rounded-full bg-ink px-2.5 py-1 text-[12px] font-medium text-paper">
        {now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
      </span>
      <span className="text-[13px] leading-tight">
        <span className="block font-medium">{now.toLocaleDateString([], { weekday: "long" })}</span>
        <span className="block text-ink-soft">{now.toLocaleDateString([], { day: "numeric", month: "short" })}</span>
      </span>
    </div>
  );
}

export function BatteryWidget() {
  const battery = useBattery();
  const r = 13;
  const c = 2 * Math.PI * r;
  return (
    <div className={`${pill} gap-2 bg-accent/15 pl-4 pr-1.5`}>
      <span className="text-[13px] leading-tight">
        <span className="block font-medium">{battery.level}%</span>
        <span className="block text-ink-soft">{battery.charging ? "Charging" : "Battery"}</span>
      </span>
      <span className="relative grid place-items-center">
        <svg width="34" height="34" viewBox="0 0 34 34" className="-rotate-90" aria-hidden>
          <circle cx="17" cy="17" r={r} fill="none" className="stroke-accent/20" strokeWidth="4" />
          <circle cx="17" cy="17" r={r} fill="none" className="stroke-accent" strokeWidth="4" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - battery.level / 100)} />
        </svg>
        {battery.charging && <BatteryCharging className="absolute h-3.5 w-3.5 text-accent-deep" />}
      </span>
    </div>
  );
}

export function AiWidget({ running, steps, onOpen }: { running: boolean; steps: number; onOpen: () => void }) {
  return (
    <m.button layout whileTap={{ scale: 0.96 }} onClick={onOpen}
      className={`${pill} gap-2.5 px-3 text-[13px] font-medium ${running ? "bg-ink text-paper" : "bg-surface/75"}`}>
      <Orb size={28} busy={running} />
      <AnimatePresence mode="popLayout" initial={false}>
        <m.span key={running ? `w${steps}` : "idle"} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} className="pr-1 leading-tight">
          {running ? (
            <>
              <span className="block">Working…</span>
              <span className="block text-[12px] font-normal opacity-70">{steps ? `${steps} step${steps === 1 ? "" : "s"}` : "Thinking"}</span>
            </>
          ) : (
            <>
              <span className="block">Your AI</span>
              <span className="block text-[12px] font-normal text-ink-soft">Ready</span>
            </>
          )}
        </m.span>
      </AnimatePresence>
    </m.button>
  );
}
