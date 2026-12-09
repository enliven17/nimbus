import { Check, Copy, RotateCcw, Volume2 } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { copyText } from "../../lib/clipboard";
import { isPowerSave } from "../../lib/lifecycle";
import { parseMarkdown, toPlain } from "../../lib/markdown";
import { nextReveal } from "../../lib/pure";
import { native } from "../../native";
import Markdown from "./Markdown";

const TICK = 60;

interface Props {
  text: string;
  streaming: boolean;
  /** An older turn, or one that finished while the sheet was closed: shows it all without animation. */
  instant: boolean;
  /** Regenerate, offered on the latest reply only. */
  onRetry?: () => void;
  /** Shown under the text, above the action row (the run's confirmation cards). */
  children?: ReactNode;
}

/** The AI's reply, released at a steady reading pace however the CLI chunks it. */
export default function Reply({ text, streaming, instant, onRetry, children }: Props) {
  const [shown, setShown] = useState(() => (instant || isPowerSave() ? text.length : 0));
  const animateFrom = useRef(shown);

  useEffect(() => {
    if (shown >= text.length) return;
    const id = setTimeout(() => setShown((s) => nextReveal(s, text, TICK, !streaming)), TICK);
    return () => clearTimeout(id);
  }, [shown, text, streaming]);

  const visible = text.slice(0, shown);
  const blocks = useMemo(() => parseMarkdown(visible), [visible]);
  const done = !streaming && shown >= text.length;

  return (
    <div>
      <div className={`select-text text-[16px] leading-relaxed ${done ? "" : "caret-last"}`}>
        <Markdown blocks={blocks} from={animateFrom.current} />
      </div>
      {children}
      {done && text && <Actions text={text} onRetry={onRetry} />}
    </div>
  );
}

function Actions({ text, onRetry }: { text: string; onRetry?: () => void }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    native.haptic("confirm");
    if (await copyText(text)) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    }
  };
  return (
    <div className="-ml-2 mt-1.5 flex text-ink-faint">
      <Action label={copied ? "Copied" : "Copy reply"} onClick={copy}>
        {copied ? <Check className="h-4 w-4 text-accent" /> : <Copy className="h-4 w-4" />}
      </Action>
      <Action label="Read aloud" onClick={() => { native.haptic(); native.speak(toPlain(text)); }}>
        <Volume2 className="h-4 w-4" />
      </Action>
      {onRetry && (
        <Action label="Try again" onClick={() => { native.haptic(); onRetry(); }}>
          <RotateCcw className="h-4 w-4" />
        </Action>
      )}
    </div>
  );
}

function Action({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return (
    <button onClick={onClick} aria-label={label} title={label} className="grid h-9 w-9 place-items-center rounded-full active:bg-ink/5 active:text-ink">
      {children}
    </button>
  );
}
