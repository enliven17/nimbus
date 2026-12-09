import { describe, expect, it } from "vitest";
import type { App } from "../native";
import { addToDock, buildTiles, defaultDock, paginate, setDockSlot } from "./apps";
import { classifySwipe } from "./gesture";
import { headline, partOfDay, type HeadlineContext } from "./headlines";
import { parseMarkdown } from "./markdown";
import { loadPrefs } from "./prefs";
import { looksLikeFullCode, nextReveal, resetsIn } from "./pure";
import { albumTheme, mixTheme, orbColors, resolveTheme } from "./theme";

const app = (label: string, category?: string): App => ({ label, pkg: `p.${label.toLowerCase()}`, category });

describe("themes", () => {
  it("derives the album theme and falls back to peach", () => {
    expect(albumTheme(null).accent).toBe(resolveTheme("peach").accent);
    expect(albumTheme(["#112233", "bad"]).accent).toBe(resolveTheme("peach").accent);
    const t = albumTheme(["#ff0000", "#0000ff"]);
    expect(t.id).toBe("album");
    expect(t.accent).not.toBe(resolveTheme("peach").accent);
  });
  it("mixes themes at the ends exactly", () => {
    const a = resolveTheme("peach");
    const b = resolveTheme("ocean");
    expect(mixTheme(a, b, 0).accent.toLowerCase()).toBe(a.accent.toLowerCase());
    expect(mixTheme(a, b, 1).accent.toLowerCase()).toBe(b.accent.toLowerCase());
  });
  it("gives the orb five colours in 0..1", () => {
    const c = orbColors(resolveTheme("aurora"));
    expect(c).toHaveLength(5);
    c.flat().forEach((v) => expect(v >= 0 && v <= 1).toBe(true));
  });
});

describe("headlines", () => {
  const base: HeadlineContext = { hour: 9, weekend: false, name: "", provider: "claude", cards: 0, running: false, artist: "", battery: 80, charging: false };
  it("is stable for a seed and never uses em dashes", () => {
    expect(headline(base, 7)).toEqual(headline(base, 7));
    for (let s = 0; s < 200; s++) {
      for (const c of [base, { ...base, name: "Deniz", hour: 2 }, { ...base, cards: 3, weekend: true }, { ...base, artist: "M83" }, { ...base, provider: "codex", running: true }]) {
        const h = headline(c, s);
        expect(h.title + h.line).not.toMatch(/—/);
        expect(h.title.length).toBeGreaterThan(0);
      }
    }
  });
  it("uses the name and warns on low battery", () => {
    const lines = Array.from({ length: 40 }, (_, s) => headline({ ...base, name: "Deniz" }, s).line);
    expect(lines.some((l) => l.includes("Deniz"))).toBe(true);
    expect(headline({ ...base, battery: 10 }, 1).line).toMatch(/charg|battery/i);
  });
  it("names the time of day", () => {
    expect(partOfDay(8)).not.toBe(partOfDay(23));
  });
});

describe("apps", () => {
  const apps = [app("Spotify", "music"), app("Tidal", "music"), app("Chess", "games"), app("Phone"), app("Messages"), app("Camera"), app("Chrome")];
  it("folds categories with 2+ apps into folders first", () => {
    const tiles = buildTiles(apps, { "p.chrome": 9 }, { music: "Tunes" });
    expect(tiles[0]).toMatchObject({ kind: "folder", id: "music", name: "Tunes" });
    expect(tiles.filter((t) => t.kind === "folder")).toHaveLength(1);
    expect(tiles[1]).toMatchObject({ kind: "app", app: { label: "Chrome" } });
  });
  it("pages and picks a dock", () => {
    expect(paginate([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
    expect(paginate([], 4)).toEqual([[]]);
    expect(defaultDock(apps)).toEqual(["p.phone", "p.messages", "p.camera", "p.chrome", "p.spotify"]);
  });
  it("edits the dock immutably", () => {
    const dock = ["a", "b"];
    expect(addToDock(dock, "c")).toEqual(["a", "b", "c"]);
    expect(addToDock(dock, "a")).toBe(dock);
    expect(addToDock(["1", "2", "3", "4", "5"], "x")).toEqual(["1", "2", "3", "4", "x"]);
    expect(setDockSlot(["a", "b", "c"], 0, "c")).toEqual(["c", "b"]);
    expect(dock).toEqual(["a", "b"]);
  });
});

describe("pure helpers", () => {
  it("formats usage resets", () => {
    const now = Date.parse("2026-01-01T00:00:00Z");
    expect(resetsIn("2026-01-01T02:10:00Z", now)).toBe("resets in 2h 10m");
    expect(resetsIn("2026-01-03T05:00:00Z", now)).toBe("resets in 2d 5h");
    expect(resetsIn("2025-12-31T00:00:00Z", now)).toBe("resets now");
    expect(resetsIn(undefined, now)).toBe("");
  });
  it("reveals whole words and catches up", () => {
    const text = "hello there friend";
    const n = nextReveal(0, text, 60, false);
    expect(n === text.length || /\s/.test(text[n])).toBe(true);
    let s = 0;
    for (let i = 0; i < 100 && s < text.length; i++) s = nextReveal(s, text, 60, true);
    expect(s).toBe(text.length);
  });
  it("parses light markdown", () => {
    const b = parseMarkdown("Hi **you**, see `x`\n\n- one\n- two [a](https://a.io)");
    expect(b[0].type).toBe("p");
    expect(b[1]).toMatchObject({ type: "ul" });
    if (b[0].type === "p") expect(b[0].lines[0].map((x) => x.type)).toEqual(["text", "bold", "text", "code"]);
    if (b[1].type === "ul") expect(b[1].items[1].some((x) => x.type === "link")).toBe(true);
  });
  it("classifies swipes, ignoring diagonals and back-gesture edges", () => {
    expect(classifySwipe({ x: 100, y: 300 }, { x: 105, y: 150 }, 400)).toBe("up");
    expect(classifySwipe({ x: 100, y: 300 }, { x: 250, y: 310 }, 400)).toBe("right");
    expect(classifySwipe({ x: 10, y: 300 }, { x: 200, y: 300 }, 400)).toBeNull();
    expect(classifySwipe({ x: 100, y: 300 }, { x: 200, y: 220 }, 400)).toBeNull();
    expect(classifySwipe({ x: 100, y: 300 }, { x: 110, y: 310 }, 400)).toBeNull();
  });
  it("auto-sends only full sign-in codes", () => {
    expect(looksLikeFullCode("abcdefghij#klmnopqrst")).toBe(true);
    expect(looksLikeFullCode("abcdefghij")).toBe(false);
    expect(looksLikeFullCode("abc#def")).toBe(false);
  });
  it("loads new prefs with safe defaults", () => {
    const p = loadPrefs(JSON.stringify({ usage: "nope", dock: [1, "a"], theme: "album", moveWithMusic: "x" }));
    expect(p.usage).toBe("both");
    expect(p.theme).toBe("album");
    expect(p.moveWithMusic).toBe(true);
    expect(p.dock.every((d) => typeof d === "string")).toBe(true);
  });
});
