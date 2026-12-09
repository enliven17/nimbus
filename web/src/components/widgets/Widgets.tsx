import { usePrefs, type WidgetId } from "../../lib/prefs";
import MusicWidget from "./Music";
import NotificationsWidget from "./Notifications";
import PromptChips from "./PromptChips";
import { AiTile, BatteryTile, ClockTile, TerminalTile } from "./Tiles";
import UsageWidget from "./Usage";

const WIDE: readonly WidgetId[] = ["notifications", "music", "usage", "prompts"];

interface Props {
  now: Date;
  running: boolean;
  failed: boolean;
  steps: number;
  /** Usage limits only exist for Claude. */
  claude: boolean;
  onOpenRun: () => void;
  onAsk: (text: string) => void;
  onTerminal: () => void;
}

/** The user's widgets in their order, as a grid that wraps: tiles share rows, wide widgets take a full row. */
export default function Widgets({ now, running, failed, steps, claude, onOpenRun, onAsk, onTerminal }: Props) {
  const prefs = usePrefs();
  const render = (id: WidgetId) => {
    switch (id) {
      case "notifications": return <NotificationsWidget now={now.getTime()} />;
      case "music": return <MusicWidget />;
      case "usage": return claude && prefs.usage !== "off" ? <UsageWidget view={prefs.usage} /> : null;
      case "clock": return <ClockTile now={now} />;
      case "battery": return <BatteryTile />;
      case "ai": return <AiTile running={running} failed={failed} steps={steps} onOpen={onOpenRun} />;
      case "terminal": return <TerminalTile onOpen={onTerminal} />;
      case "prompts": return <PromptChips onAsk={onAsk} />;
    }
  };

  return (
    <div className="grid grid-cols-[repeat(auto-fit,minmax(120px,1fr))] gap-2 [&>*:empty]:hidden">
      {prefs.widgets.filter((w) => w.on).map((w) => (
        <div key={w.id} className={`min-w-0 empty:hidden ${WIDE.includes(w.id) ? "col-span-full" : ""}`}>{render(w.id)}</div>
      ))}
    </div>
  );
}
