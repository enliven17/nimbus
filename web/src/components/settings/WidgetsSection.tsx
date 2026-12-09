import { ChevronDown, ChevronUp } from "lucide-react";
import { moveWidget, setPrefs, toggleWidget, usePrefs, type WidgetId } from "../../lib/prefs";
import { native } from "../../native";
import { Divider, Section, Toggle } from "./ui";

const LABELS: Record<WidgetId, string> = {
  notifications: "Notifications",
  music: "Music player",
  usage: "Claude usage",
  clock: "Clock and date",
  battery: "Battery",
  ai: "AI progress",
  terminal: "Terminal",
  prompts: "Prompt ideas",
};

export default function WidgetsSection() {
  const { widgets } = usePrefs();
  const move = (id: WidgetId, by: -1 | 1) => {
    native.haptic();
    setPrefs({ widgets: moveWidget(widgets, id, by) });
  };
  return (
    <Section title="Widgets">
      {widgets.map((w, i) => (
        <div key={w.id}>
          {i > 0 && <Divider />}
          <div className="flex items-center gap-1 py-2 pl-4 pr-3">
            <span className={`flex-1 text-[15px] ${w.on ? "" : "text-ink-faint"}`}>{LABELS[w.id]}</span>
            <button onClick={() => move(w.id, -1)} disabled={i === 0} aria-label={`Move ${LABELS[w.id]} up`} className="grid h-10 w-10 place-items-center rounded-full disabled:opacity-25">
              <ChevronUp className="h-[18px] w-[18px]" />
            </button>
            <button onClick={() => move(w.id, 1)} disabled={i === widgets.length - 1} aria-label={`Move ${LABELS[w.id]} down`} className="mr-1 grid h-10 w-10 place-items-center rounded-full disabled:opacity-25">
              <ChevronDown className="h-[18px] w-[18px]" />
            </button>
            <Toggle on={w.on} label={`Show ${LABELS[w.id]}`} onChange={() => setPrefs({ widgets: toggleWidget(widgets, w.id) })} />
          </div>
        </div>
      ))}
    </Section>
  );
}
