import { Fragment, type ReactNode } from "react";
import { safeUrl } from "../../lib/cards";
import type { Block, Inline } from "../../lib/markdown";
import { native } from "../../native";

/** Words at or after `from` (a source offset) animate in; earlier ones are already on screen. */
function words(text: string, at: number, from: number): ReactNode[] {
  let offset = at;
  return text.split(/(\s+)/).map((part) => {
    const start = offset;
    offset += part.length;
    if (!part || /^\s+$/.test(part)) return part;
    return start >= from ? <span key={start} className="reveal-word">{part}</span> : <Fragment key={start}>{part}</Fragment>;
  });
}

function InlineView({ x, from }: { x: Inline; from: number }) {
  switch (x.type) {
    case "bold": return <strong className="font-semibold">{words(x.text, x.at + 2, from)}</strong>;
    case "code": return <code className={`rounded-md bg-ink/[0.07] px-1.5 py-0.5 font-mono text-[0.9em] ${x.at >= from ? "reveal-word" : ""}`}>{x.text}</code>;
    case "link": {
      const url = safeUrl(x.href);
      return (
        <a href={url ?? undefined} onClick={(e) => { e.preventDefault(); if (url) native.openUrl(url); }}
          className={`text-accent-deep underline decoration-accent/40 underline-offset-2 ${x.at >= from ? "reveal-word" : ""}`}>
          {x.text}
        </a>
      );
    }
    default: return <>{words(x.text, x.at, from)}</>;
  }
}

const line = (parts: Inline[], from: number) => parts.map((x) => <InlineView key={x.at} x={x} from={from} />);

export default function Markdown({ blocks, from }: { blocks: Block[]; from: number }) {
  return (
    <>
      {blocks.map((b, i) => {
        if (b.type === "p") {
          return (
            <p key={i} className="mb-3 last:mb-0">
              {b.lines.map((l, j) => <Fragment key={j}>{j > 0 && <br />}{line(l, from)}</Fragment>)}
            </p>
          );
        }
        const List = b.type;
        return (
          <List key={i} className={`mb-3 space-y-1 pl-5 last:mb-0 ${b.type === "ul" ? "list-disc" : "list-decimal"} marker:text-ink-faint`}>
            {b.items.map((item, j) => <li key={j}>{line(item, from)}</li>)}
          </List>
        );
      })}
    </>
  );
}
