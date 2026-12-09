/**
 * The Markdown chat replies use: headings, paragraphs, lists, quotes, tables, fenced code,
 * **bold**, *italic*, `code` and links. Every piece keeps its offset in the source (`at`),
 * a stable key while the text is still streaming in, and what the word reveal compares against.
 */

export type Inline =
  | { type: "text"; text: string; at: number }
  | { type: "bold"; text: string; at: number }
  | { type: "italic"; text: string; at: number }
  | { type: "code"; text: string; at: number }
  | { type: "link"; text: string; href: string; at: number };

export type Block =
  | { type: "p"; lines: Inline[][]; at: number }
  | { type: "h"; level: 1 | 2 | 3; text: Inline[]; at: number }
  | { type: "ul" | "ol"; items: Inline[][]; at: number }
  | { type: "quote"; lines: Inline[][]; at: number }
  | { type: "code"; lang: string; text: string; at: number }
  | { type: "table"; head: Inline[][]; rows: Inline[][][]; at: number };

const INLINE =
  /\*\*([^*]+)\*\*|`([^`]+)`|\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)|(https?:\/\/[^\s)]+[^\s).,!?])|\*([^*\s][^*]*?)\*|(?<!\w)_([^_\s][^_]*?)_(?!\w)/g;

export function parseInline(src: string, offset = 0): Inline[] {
  const out: Inline[] = [];
  let last = 0;
  for (const m of src.matchAll(INLINE)) {
    const i = m.index ?? 0;
    if (i > last) out.push({ type: "text", text: src.slice(last, i), at: offset + last });
    const at = offset + i;
    if (m[1]) out.push({ type: "bold", text: m[1], at });
    else if (m[2]) out.push({ type: "code", text: m[2], at });
    else if (m[3]) out.push({ type: "link", text: m[3], href: m[4], at });
    else if (m[5]) out.push({ type: "link", text: m[5], href: m[5], at });
    else out.push({ type: "italic", text: m[6] ?? m[7], at });
    last = i + m[0].length;
  }
  if (last < src.length) out.push({ type: "text", text: src.slice(last), at: offset + last });
  return out;
}

const BULLET = /^\s*[-*•+]\s+/;
const NUMBER = /^\s*\d+[.)]\s+/;
const HEADING = /^(#{1,6})\s+/;
const QUOTE = /^\s*>\s?/;
const FENCE = /^\s*```\s*([\w+-]*)/;
const TABLE_SEP = /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/;

interface Line { text: string; at: number }

/** Strips a lead pattern and parses the rest, keeping offsets right. */
const after = (l: Line, re: RegExp) => {
  const lead = l.text.match(re)?.[0].length ?? 0;
  return parseInline(l.text.slice(lead), l.at + lead);
};

const cells = (l: Line): Inline[][] => {
  const parts: Inline[][] = [];
  let at = l.at;
  for (const raw of l.text.split("|")) {
    const trimmed = raw.trim();
    if (trimmed) parts.push(parseInline(trimmed, at + raw.indexOf(trimmed)));
    at += raw.length + 1;
  }
  return parts;
};

export function parseMarkdown(src: string): Block[] {
  const lines: Line[] = [];
  let at = 0;
  for (const text of src.split("\n")) {
    lines.push({ text, at });
    at += text.length + 1;
  }
  const blocks: Block[] = [];
  let para: Line[] = [];
  const flush = () => {
    if (para.length) blocks.push({ type: "p", lines: para.map((l) => parseInline(l.text, l.at)), at: para[0].at });
    para = [];
  };
  // takes consecutive lines matching `test`
  const run = (i: number, test: (l: Line) => boolean) => {
    let j = i;
    while (j < lines.length && test(lines[j])) j++;
    return j;
  };

  for (let i = 0; i < lines.length; ) {
    const l = lines[i];
    const fence = l.text.match(FENCE);
    if (fence) {
      flush();
      const end = run(i + 1, (x) => !FENCE.test(x.text));
      // an unclosed fence (still streaming) shows what has arrived so far
      blocks.push({ type: "code", lang: fence[1] ?? "", text: lines.slice(i + 1, end).map((x) => x.text).join("\n"), at: l.at });
      i = end + 1;
    } else if (!l.text.trim()) {
      flush();
      i++;
    } else if (HEADING.test(l.text)) {
      flush();
      const level = Math.min(3, l.text.match(HEADING)![1].length) as 1 | 2 | 3;
      blocks.push({ type: "h", level, text: after(l, HEADING), at: l.at });
      i++;
    } else if (l.text.trim().startsWith("|") && i + 1 < lines.length && TABLE_SEP.test(lines[i + 1].text)) {
      flush();
      const end = run(i + 2, (x) => x.text.trim().startsWith("|"));
      blocks.push({ type: "table", head: cells(l), rows: lines.slice(i + 2, end).map(cells), at: l.at });
      i = end;
    } else if (QUOTE.test(l.text)) {
      flush();
      const end = run(i, (x) => QUOTE.test(x.text));
      blocks.push({ type: "quote", lines: lines.slice(i, end).map((x) => after(x, QUOTE)), at: l.at });
      i = end;
    } else if (BULLET.test(l.text) || NUMBER.test(l.text)) {
      flush();
      const re = BULLET.test(l.text) ? BULLET : NUMBER;
      const end = run(i, (x) => re.test(x.text));
      blocks.push({ type: re === BULLET ? "ul" : "ol", items: lines.slice(i, end).map((x) => after(x, re)), at: l.at });
      i = end;
    } else {
      para.push(l);
      i++;
    }
  }
  flush();
  return blocks;
}

/** Reply text without Markdown marks, for reading aloud. */
export const toPlain = (src: string) =>
  src
    .replace(/```[\w+-]*\n?/g, "")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/^\s*(?:#{1,6}\s+|>\s?|[-*•+]\s+|\|?\s*:?-+:?\s*\|.*$)/gm, "")
    .replace(/[*_`|]/g, "")
    .trim();
