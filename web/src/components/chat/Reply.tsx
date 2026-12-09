import { Check, Copy } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { copyText } from "../../lib/clipboard";
import { isPowerSave } from "../../lib/lifecycle";
import { parseMarkdown } from "../../lib/markdown";
import { nextReveal } from "../../lib/pure";
import { native } from "../../native";
import Markdown from "./Markdown";

const TICK = 60;

/**
 * The AI's reply, released at a steady reading pace however the CLI chunks it.
 * `instant` (an older turn, or one that finished while the sheet was closed) shows it all without animation.
 */
export default function Reply({ text, streaming, instant }: { text: string; streaming: boolean; instant: boolean }) {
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
      <div className={`select-text text-[16px] leading-relaxed ${streaming || !done ? "caret-last" : ""}`}>
        <Markdown blocks={blocks} from={animateFrom.current} />
      </div>
      {done && text && <CopyButton text={text} />}
    </div>
  );
}

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    native.haptic("confirm");
    if (await copyText(text)) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    }
  };
  return (
    <button onClick={copy} className="mt-2 flex h-8 items-center gap-1.5 rounded-full px-2.5 text-[12px] text-ink-soft active:bg-ink/5" aria-label="Copy reply">
      {copied ? <Check className="h-3.5 w-3.5 text-accent" /> : <Copy className="h-3.5 w-3.5" />}
      {copied ? "Copied" : "Copy"}
    </button>
  );
}
