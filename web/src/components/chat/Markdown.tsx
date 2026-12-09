import { Check, Copy } from "lucide-react";
import { Fragment, useState, type ReactNode } from "react";
import { safeUrl } from "../../lib/cards";
import { copyText } from "../../lib/clipboard";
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

const fresh = (at: number, from: number) => (at >= from ? "reveal-word" : "");

function InlineView({ x, from }: { x: Inline; from: number }) {
  switch (x.type) {
    case "bold": return <strong className="font-semibold">{words(x.text, x.at + 2, from)}</strong>;
    case "italic": return <em>{words(x.text, x.at + 1, from)}</em>;
    case "code": return <code className={`rounded-md bg-ink/[0.07] px-1.5 py-0.5 font-mono text-[0.88em] ${fresh(x.at, from)}`}>{x.text}</code>;
    case "link": {
      const url = safeUrl(x.href);
      return (
        <a href={url ?? undefined} onClick={(e) => { e.preventDefault(); if (url) native.openUrl(url); }}
          className={`text-accent-deep underline decoration-accent/40 underline-offset-2 ${fresh(x.at, from)}`}>
          {x.text}
        </a>
      );
    }
    default: return <>{words(x.text, x.at, from)}</>;
  }
}

const line = (parts: Inline[], from: number) => parts.map((x) => <InlineView key={x.at} x={x} from={from} />);
const lines = (ls: Inline[][], from: number) => ls.map((l, j) => <Fragment key={j}>{j > 0 && <br />}{line(l, from)}</Fragment>);

const HEADING = { 1: "text-[21px]", 2: "text-[19px]", 3: "text-[17px]" } as const;

/** Chat reply Markdown. Blocks keyed by source offset, so streaming only appends. */
export default function Markdown({ blocks, from }: { blocks: Block[]; from: number }) {
  return (
    <>
      {blocks.map((b) => {
        switch (b.type) {
          case "h": return <p key={b.at} role="heading" aria-level={b.level + 1} className={`mb-2 mt-4 font-semibold tracking-[-0.01em] first:mt-0 ${HEADING[b.level]}`}>{line(b.text, from)}</p>;
          case "p": return <p key={b.at} className="mb-3 last:mb-0">{lines(b.lines, from)}</p>;
          case "quote": return <blockquote key={b.at} className="mb-3 border-l-2 border-ink/15 pl-3 text-ink-soft last:mb-0">{lines(b.lines, from)}</blockquote>;
          case "code": return <CodeBlock key={b.at} lang={b.lang} text={b.text} fresh={b.at >= from} />;
          case "table": return <Table key={b.at} head={b.head} rows={b.rows} from={from} />;
          default: {
            const List = b.type;
            return (
              <List key={b.at} className={`mb-3 space-y-1 pl-5 last:mb-0 ${b.type === "ul" ? "list-disc" : "list-decimal"} marker:text-ink-faint`}>
                {b.items.map((item, j) => <li key={j}>{line(item, from)}</li>)}
              </List>
            );
          }
        }
      })}
    </>
  );
}

function CodeBlock({ lang, text, fresh: isNew }: { lang: string; text: string; fresh: boolean }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className={`mb-3 overflow-hidden rounded-[16px] bg-ink/[0.06] last:mb-0 ${isNew ? "reveal-word block" : ""}`}>
      <div className="flex h-9 items-center justify-between pl-3.5 pr-1.5 text-[12px] text-ink-soft">
        <span>{lang || "code"}</span>
        <button onClick={async () => { native.haptic(); if (await copyText(text)) { setCopied(true); setTimeout(() => setCopied(false), 1500); } }}
          className="flex h-7 items-center gap-1 rounded-full px-2 active:bg-ink/5" aria-label="Copy code">
          {copied ? <Check className="h-3.5 w-3.5 text-accent" /> : <Copy className="h-3.5 w-3.5" />}
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
      {/* long lines scroll inside the block only */}
      <pre className="no-scrollbar overflow-x-auto px-3.5 pb-3 font-mono text-[13px] leading-relaxed"><code>{text}</code></pre>
    </div>
  );
}

function Table({ head, rows, from }: { head: Inline[][]; rows: Inline[][][]; from: number }) {
  return (
    <div className="no-scrollbar mb-3 overflow-x-auto rounded-[14px] border border-ink/10 last:mb-0">
      <table className="w-full border-collapse text-[14px]">
        <thead className="bg-ink/[0.04]">
          <tr>{head.map((c, i) => <th key={i} className="px-3 py-2 text-left font-semibold">{line(c, from)}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className="border-t border-ink/10">{r.map((c, j) => <td key={j} className="px-3 py-2 align-top">{line(c, from)}</td>)}</tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
