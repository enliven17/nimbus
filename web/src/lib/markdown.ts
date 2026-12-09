/** A small Markdown subset for chat replies: paragraphs, lists, **bold**, `code` and links. */

export type Inline =
  | { type: "text"; text: string; at: number }
  | { type: "bold"; text: string; at: number }
  | { type: "code"; text: string; at: number }
  | { type: "link"; text: string; href: string; at: number };

export type Block = { type: "p"; lines: Inline[][] } | { type: "ul" | "ol"; items: Inline[][] };

const INLINE = /\*\*([^*]+)\*\*|`([^`]+)`|\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)|(https?:\/\/[^\s)]+[^\s).,!?])/g;

/** `at` is each piece's offset in the source, a stable key while text is still streaming in. */
export function parseInline(src: string, offset = 0): Inline[] {
  const out: Inline[] = [];
  let last = 0;
  for (const m of src.matchAll(INLINE)) {
    const i = m.index ?? 0;
    if (i > last) out.push({ type: "text", text: src.slice(last, i), at: offset + last });
    if (m[1]) out.push({ type: "bold", text: m[1], at: offset + i });
    else if (m[2]) out.push({ type: "code", text: m[2], at: offset + i });
    else if (m[3]) out.push({ type: "link", text: m[3], href: m[4], at: offset + i });
    else out.push({ type: "link", text: m[5], href: m[5], at: offset + i });
    last = i + m[0].length;
  }
  if (last < src.length) out.push({ type: "text", text: src.slice(last), at: offset + last });
  return out;
}

const BULLET = /^\s*[-*•]\s+/;
const NUMBER = /^\s*\d+[.)]\s+/;

export function parseMarkdown(src: string): Block[] {
  const blocks: Block[] = [];
  let pos = 0;
  for (const chunk of src.split(/\n{2,}/)) {
    const start = src.indexOf(chunk, pos);
    pos = start + chunk.length;
    let at = start;
    const lines = chunk.split("\n").map((text) => {
      const line = { text, at };
      at += text.length + 1;
      return line;
    }).filter((l) => l.text.trim());
    if (!lines.length) continue;
    const kind = lines.every((l) => BULLET.test(l.text)) ? "ul" : lines.every((l) => NUMBER.test(l.text)) ? "ol" : "p";
    if (kind === "p") {
      blocks.push({ type: "p", lines: lines.map((l) => parseInline(l.text, l.at)) });
    } else {
      const re = kind === "ul" ? BULLET : NUMBER;
      blocks.push({
        type: kind,
        items: lines.map((l) => {
          const lead = l.text.match(re)?.[0].length ?? 0;
          return parseInline(l.text.slice(lead), l.at + lead);
        }),
      });
    }
  }
  return blocks;
}
