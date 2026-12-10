import { describe, expect, it } from "vitest";
import { parseMarkdown, toPlain } from "./markdown";
import { chatDate, chatTitle, upsertChat, type SavedChat } from "./history";
import { THEMES, hexToRgb } from "./theme";
import { reduceRuns, type AgentEvent, type Run } from "../run";

const play = (events: AgentEvent[]) => events.reduce<Run[]>(reduceRuns, []);
const ask = { id: "a", title: "Send this message?", rows: [["To", "Melis"]] as [string, string][], text: "hi", button: "Send" };

describe("markdown blocks", () => {
  it("parses headings, quotes, code, tables and italics with offsets", () => {
    const src = "# Title\n\nSome *soft* and **bold**\n\n> quoted\n\n```js\nlet a = 1\n```\n\n| A | B |\n| - | - |\n| 1 | 2 |";
    const blocks = parseMarkdown(src);
    expect(blocks.map((b) => b.type)).toEqual(["h", "p", "quote", "code", "table"]);
    const p = blocks[1];
    expect(p.type === "p" && p.lines[0].map((x) => x.type)).toEqual(["text", "italic", "text", "bold"]);
    const code = blocks[3];
    expect(code.type === "code" && [code.lang, code.text]).toEqual(["js", "let a = 1"]);
    const table = blocks[4];
    expect(table.type === "table" && table.rows[0].length).toBe(2);
    blocks.forEach((b) => expect(src.slice(b.at)).toMatch(/^[#S>`|]/));
  });
  it("shows an unclosed code fence while it streams", () => {
    const [b] = parseMarkdown("```py\nprint(1)");
    expect(b.type === "code" && b.text).toBe("print(1)");
  });
  it("keeps snake_case words as text", () => {
    const [b] = parseMarkdown("use my_var_name here");
    expect(b.type === "p" && b.lines[0]).toHaveLength(1);
  });
  it("strips marks for reading aloud", () => {
    expect(toPlain("## Hi\n- **one** and [link](https://x.y)\n-5 degrees")).toBe("Hi\none and link\n-5 degrees");
  });
});

describe("inline confirmations", () => {
  it("attach to the working run and settle on answer", () => {
    const runs = play([{ type: "begin", prompt: "text Melis" }, { type: "confirm", ask }, { type: "confirm_answer", id: "a", ok: true }, { type: "confirm_done", id: "a" }]);
    expect(runs[0].confirms?.[0].state).toBe("yes");
  });
  it("read as no answer when native gives up first", () => {
    const runs = play([{ type: "begin", prompt: "x" }, { type: "confirm", ask }, { type: "confirm_done", id: "a" }]);
    expect(runs[0].confirms?.[0].state).toBe("timeout");
  });
  it("are left to the floating card when no run is active", () => {
    expect(play([{ type: "confirm", ask }])).toEqual([]);
  });
});

describe("chat history", () => {
  const chat = (id: string, at: number): SavedChat => ({ id, title: id, at, bot: null, runs: [] });
  it("keeps newest first without duplicates", () => {
    expect(upsertChat([chat("a", 1), chat("b", 2)], chat("a", 3)).map((c) => c.id)).toEqual(["a", "b"]);
  });
  it("titles from the first prompt", () => {
    expect(chatTitle([{ prompt: "  plan   my day ", steps: [], text: "", status: "done" }])).toBe("plan my day");
  });
  it("dates relative to today", () => {
    const now = new Date(2026, 11, 9, 15).getTime();
    expect(chatDate(now - 3600_000, now)).toBe("Today");
    expect(chatDate(now - 86_400_000, now)).toBe("Yesterday");
  });
});

const lum = (hex: string) => {
  const c = hexToRgb(hex).map((v) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};
const contrast = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

it.each(THEMES.map((t) => [t.id, t] as const))("%s secondary text meets AA", (_, t) => {
  for (const bg of [...t.bg, t.surface]) expect(contrast(t.inkFaint, bg)).toBeGreaterThanOrEqual(4.5);
});

describe("dark themes", () => {
  const dark = THEMES.filter((t) => t.dark);
  it("are plentiful", () => expect(dark.length).toBeGreaterThanOrEqual(8));
  it.each(dark.map((t) => [t.id, t] as const))("%s reads well", (_, t) => {
    t.bg.forEach((bg) => {
      expect(contrast(t.ink, bg)).toBeGreaterThan(12);
      expect(contrast(t.inkSoft, bg)).toBeGreaterThan(4.5);
      expect(contrast(t.accentDeep, bg)).toBeGreaterThan(4.5);
    });
    expect(contrast(t.inkSoft, t.surface)).toBeGreaterThan(4.5);
    expect(contrast(t.paper, t.ink)).toBeGreaterThan(12);
  });
});
