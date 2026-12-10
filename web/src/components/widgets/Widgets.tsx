import type { AgentView } from "../../lib/agents";
import { usePrefs, type WidgetId } from "../../lib/prefs";
import AgentsRow from "../agents/AgentsRow";
import MusicWidget from "./Music";
import { AiTile, BatteryTile, ClockTile } from "./Tiles";
import UsageWidget from "./Usage";

// notifications live at the top of home and Terminal is a key in the dock row, so neither is a tile here
const WIDE: readonly WidgetId[] = ["agents", "music"];
// two bars need two tile widths; it still shares a row with a clock or battery tile when there is room
const DOUBLE: readonly WidgetId[] = ["usage"];

interface Props {
  now: Date;
  running: boolean;
  failed: boolean;
  steps: number;
  /** Usage limits only exist for Claude. */
  claude: boolean;
  onOpenRun: () => void;
  onAgent: (v: AgentView) => void;
  /** Another layer is over home, so nothing here needs to move. */
  covered: boolean;
}

/** The user's widgets in their chosen order, in the scrollable area above the dock. */
export default function Widgets({ now, running, failed, steps, claude, onOpenRun, onAgent, covered }: Props) {
  const prefs = usePrefs();
  const ids = prefs.widgets.filter((w) => w.on && w.id !== "notifications" && w.id !== "terminal").map((w) => w.id);

  const render = (id: WidgetId) => {
    switch (id) {
      case "agents": return <AgentsRow onOpen={onAgent} covered={covered} />;
      case "music": return <MusicWidget />;
      case "usage": return claude && prefs.usage !== "off" ? <UsageWidget view={prefs.usage} /> : null;
      case "clock": return <ClockTile now={now} />;
      case "battery": return <BatteryTile />;
      case "ai": return <AiTile running={running} failed={failed} steps={steps} onOpen={onOpenRun} />;
      default: return null;
    }
  };

  return (
    <div className="grid grid-cols-[repeat(auto-fit,minmax(110px,1fr))] gap-2 empty:hidden">
      {ids.map((id) => (
        <div key={id} className={`min-w-0 empty:hidden ${WIDE.includes(id) ? "col-span-full" : DOUBLE.includes(id) ? "col-span-2" : ""}`}>{render(id)}</div>
      ))}
    </div>
  );
}
