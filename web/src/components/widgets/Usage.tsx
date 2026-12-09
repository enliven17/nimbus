import { useEffect } from "react";
import { useStill } from "../../lib/lifecycle";
import { useUsageData } from "../../lib/live";
import type { UsageView } from "../../lib/prefs";
import { resetsIn } from "../../lib/pure";
import { native, on, type UsageWindow } from "../../native";
import { useNow } from "../../useOrb";

/** Claude plan limits: refreshed on show, on resume and every 5 minutes while on screen. */
export default function UsageWidget({ view }: { view: UsageView }) {
  const usage = useUsageData();
  const paused = useStill();
  const now = useNow();

  useEffect(() => {
    native.usage(false);
    if (paused) return;
    const id = setInterval(() => native.usage(false), 5 * 60_000);
    const off = on("resume", () => native.usage(false));
    return () => {
      clearInterval(id);
      off();
    };
  }, [paused]);

  if (!usage?.available) return null;
  const rows = [
    view !== "week" && usage.session ? { label: "5 hour limit", w: usage.session } : null,
    view !== "session" && usage.week ? { label: "Weekly limit", w: usage.week } : null,
  ].filter((r): r is { label: string; w: UsageWindow } => !!r);
  if (!rows.length) return null;

  return (
    <div className="space-y-2.5 rounded-[22px] bg-surface/75 p-3">
      {rows.map(({ label, w }) => {
        const pct = Math.min(100, Math.max(0, w.percent));
        return (
          <div key={label}>
            <div className="flex items-baseline justify-between gap-2 text-[13px]">
              <span className="font-medium">{label}</span>
              <span className="truncate text-[12px] text-ink-soft">{`${Math.round(pct)}% used, ${resetsIn(w.resetsAt, now.getTime())}`}</span>
            </div>
            <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-ink/10" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pct)}>
              <div className={`h-full origin-left rounded-full transition-transform duration-700 ${pct >= 90 ? "bg-red-500" : "bg-accent"}`} style={{ transform: `scaleX(${pct / 100})` }} />
            </div>
          </div>
        );
      })}
    </div>
  );
}
