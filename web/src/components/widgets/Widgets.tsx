import { usePrefs, type WidgetId } from "../../lib/prefs";
import { groupWidgets } from "../../lib/pure";
import MusicWidget from "./Music";
import { AiWidget, BatteryWidget, ClockWidget } from "./Pills";
import PromptChips from "./PromptChips";

const SMALL: readonly WidgetId[] = ["clock", "battery", "ai"];

interface Props {
  now: Date;
  running: boolean;
  steps: number;
  onOpenRun: () => void;
  onAsk: (text: string) => void;
}

/** The user's widgets in their chosen order; small ones share a scrolling row. */
export default function Widgets({ now, running, steps, onOpenRun, onAsk }: Props) {
  const { widgets } = usePrefs();
  const rows = groupWidgets(widgets.filter((w) => w.on).map((w) => w.id), SMALL);

  const render = (id: WidgetId) => {
    switch (id) {
      case "music": return <MusicWidget key={id} />;
      case "clock": return <ClockWidget key={id} now={now} />;
      case "battery": return <BatteryWidget key={id} />;
      case "ai": return <AiWidget key={id} running={running} steps={steps} onOpen={onOpenRun} />;
      case "prompts": return <PromptChips key={id} onAsk={onAsk} />;
    }
  };

  return (
    <div className="space-y-2">
      {rows.map((row) =>
        row.length > 1 || SMALL.includes(row[0]) ? (
          <div key={row.join()} className="no-scrollbar -mx-2 flex gap-2 overflow-x-auto px-2">{row.map(render)}</div>
        ) : (
          render(row[0])
        ),
      )}
    </div>
  );
}
