import { useEffect } from "react";
import { useStill } from "../../lib/lifecycle";
import { refreshUsage, useUsageData } from "../../lib/live";
import type { UsageView } from "../../lib/prefs";
import { resetsIn } from "../../lib/pure";
import { native, on, type UsageWindow } from "../../native";
import { timeAgo } from "../icons";
import { useNow } from "../../useOrb";
import { tile } from "./Tiles";

/** Claude plan limits. Automatic refreshes are throttled to one per 5 minutes; tapping forces one. */
export default function UsageWidget({ view }: { view: UsageView }) {
  const data = useUsageData();
  const usage = data?.u;
  const paused = useStill();
  const now = useNow();

  useEffect(() => {
    refreshUsage();
    if (paused) return;
    const id = setInterval(() => refreshUsage(), 5 * 60_000);
    const off = on("resume", () => refreshUsage());
    return () => {
      clearInterval(id);
      off();
    };
  }, [paused]);

  if (!usage?.available) return null;
  const rows = [
    view !== "week" && usage.session ? { label: "5h", name: "5 hour limit", w: usage.session } : null,
    view !== "session" && usage.week ? { label: "Week", name: "Weekly limit", w: usage.week } : null,
  ].filter((r): r is { label: string; name: string; w: UsageWindow } => !!r);
  if (!rows.length) return null;

  const t = now.getTime();
  const summary = rows.map(({ name, w }) => `${name} ${Math.round(w.percent)}% used, ${resetsIn(w.resetsAt, t)}`).join(". ");
  const updated = usage.stale && data ? `Updated ${timeAgo(data.at, t)}` : "";

  return (
    <button onClick={() => { native.haptic(); refreshUsage(true); }} aria-label={`Claude usage. ${summary}. ${updated ? updated + ". " : ""}Tap to refresh`} title={updated || undefined}
      className={`${tile} w-full gap-3 ${updated ? "opacity-70" : ""}`}>
      {rows.map(({ label, w }) => {
        const pct = Math.min(100, Math.max(0, w.percent));
        return (
          <span key={label} className="flex min-w-0 flex-1 items-center gap-2" aria-hidden>
            <span className="shrink-0 text-[13px]"><span className="text-ink-soft">{label}</span> <span className="font-medium tabular-nums">{Math.round(pct)}%</span></span>
            <span className="h-1.5 min-w-4 flex-1 overflow-hidden rounded-full bg-ink/10">
              <span className={`block h-full origin-left rounded-full transition-transform duration-700 ${pct >= 90 ? "bg-red-500" : "bg-accent"}`} style={{ transform: `scaleX(${pct / 100})` }} />
            </span>
          </span>
        );
      })}
    </button>
  );
}
