import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { usePrefs, type WidgetId } from "../../lib/prefs";
import MusicWidget from "./Music";
import { AiTile, BatteryTile, ClockTile } from "./Tiles";
import UsageWidget from "./Usage";

// notifications live at the top of home and Terminal is a key in the dock row, so neither is a tile here
const WIDE: readonly WidgetId[] = ["music", "usage"];

interface Props {
  now: Date;
  running: boolean;
  failed: boolean;
  steps: number;
  /** Usage limits only exist for Claude. */
  claude: boolean;
  /** Changing this re-measures from all widgets (home came back, screen resized). */
  fitKey: string;
  onOpenRun: () => void;
}

/**
 * The user's widgets in their order (that order is the priority), as a grid that wraps.
 * Home never scrolls, so widgets that do not fit the space are left out, last ones first.
 */
export default function Widgets({ now, running, failed, steps, claude, fitKey, onOpenRun }: Props) {
  const prefs = usePrefs();
  const box = useRef<HTMLDivElement>(null);
  const ids = prefs.widgets.filter((w) => w.on && w.id !== "notifications" && w.id !== "terminal").map((w) => w.id);
  const [limit, setLimit] = useState(ids.length);
  const idKey = ids.join();

  useLayoutEffect(() => {
    setLimit(ids.length);
  }, [fitKey, idKey, ids.length]);
  // Drop one more widget while the grid is taller than its slot: after every render,
  // and when a widget grows on its own (music starts, usage numbers arrive)
  const fit = () => {
    const el = box.current;
    if (el && el.scrollHeight > el.clientHeight + 1) setLimit((n) => Math.max(0, n - 1));
  };
  useLayoutEffect(fit);
  useEffect(() => {
    const el = box.current;
    if (!el?.firstElementChild) return;
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    ro.observe(el.firstElementChild);
    return () => ro.disconnect();
  }, []);

  const render = (id: WidgetId) => {
    switch (id) {
      case "music": return <MusicWidget />;
      case "usage": return claude && prefs.usage !== "off" ? <UsageWidget view={prefs.usage} /> : null;
      case "clock": return <ClockTile now={now} />;
      case "battery": return <BatteryTile />;
      case "ai": return <AiTile running={running} failed={failed} steps={steps} onOpen={onOpenRun} />;
      default: return null;
    }
  };

  return (
    <div ref={box} className="min-h-0 flex-1 overflow-hidden">
      <div className="grid grid-cols-[repeat(auto-fit,minmax(110px,1fr))] gap-2 [&>*:empty]:hidden">
        {ids.slice(0, limit).map((id) => (
          <div key={id} className={`min-w-0 empty:hidden ${WIDE.includes(id) ? "col-span-full" : ""}`}>{render(id)}</div>
        ))}
      </div>
    </div>
  );
}
