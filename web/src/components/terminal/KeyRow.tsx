import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp } from "lucide-react";
import type { ReactNode } from "react";

const KEYS: { label: ReactNode; name: string; seq: string }[] = [
  { label: "Esc", name: "Escape", seq: "\x1b" },
  { label: "Tab", name: "Tab", seq: "\t" },
  { label: <ArrowLeft className="h-4 w-4" />, name: "Left", seq: "\x1b[D" },
  { label: <ArrowUp className="h-4 w-4" />, name: "Up", seq: "\x1b[A" },
  { label: <ArrowDown className="h-4 w-4" />, name: "Down", seq: "\x1b[B" },
  { label: <ArrowRight className="h-4 w-4" />, name: "Right", seq: "\x1b[C" },
  { label: "|", name: "Pipe", seq: "|" },
  { label: "-", name: "Dash", seq: "-" },
  { label: "/", name: "Slash", seq: "/" },
  { label: "~", name: "Tilde", seq: "~" },
];

const key = "grid h-10 min-w-[42px] shrink-0 place-items-center rounded-[12px] bg-surface/75 px-2 font-mono text-[13px] active:scale-95";

/** Keys phone keyboards lack. pointerdown is cancelled so the terminal keeps keyboard focus. */
export default function KeyRow({ ctrl, onCtrl, onKey }: { ctrl: boolean; onCtrl: () => void; onKey: (seq: string) => void }) {
  return (
    <div className="no-scrollbar flex shrink-0 gap-1.5 overflow-x-auto px-3 py-2" role="toolbar" aria-label="Extra keys">
      <button onPointerDown={(e) => e.preventDefault()} onClick={onCtrl} aria-pressed={ctrl} aria-label="Control, sticky"
        className={`${key} ${ctrl ? "!bg-accent text-white" : ""}`}>
        Ctrl
      </button>
      {KEYS.map((k) => (
        <button key={k.name} onPointerDown={(e) => e.preventDefault()} onClick={() => onKey(k.seq)} aria-label={k.name} className={key}>
          {k.label}
        </button>
      ))}
    </div>
  );
}
