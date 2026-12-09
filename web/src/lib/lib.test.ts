import { describe, expect, it } from "vitest";
import type { Card, Media, OrbState, Provider } from "../native";
import { cardFacts, cardItems, cardKind, domain, relativeTime, route, safeUrl } from "./cards";
import { loadPrefs, moveWidget, normalizeWidgets, WIDGET_IDS } from "./prefs";
import { decodeBase64, groupWidgets, mediaPosition, needsSetup, sortProviders, withCtrl } from "./pure";
import { accentPalette, hexToRgb, resolveTheme, themeVars } from "./theme";

const card = (c: Partial<Card>): Card => ({ id: "x", title: "T", icon: "sparkles", time: 0, ...c });

describe("theme", () => {
  it("resolves known ids and falls back to peach", () => {
    expect(resolveTheme("midnight").dark).toBe(true);
    expect(resolveTheme("nope").id).toBe("peach");
    expect(resolveTheme(null).id).toBe("peach");
  });
  it("converts hex to channels", () => {
    expect(hexToRgb("#7C5CFF")).toEqual([124, 92, 255]);
    expect(hexToRgb("#fff")).toEqual([255, 255, 255]);
    expect(hexToRgb("zzz")).toEqual([0, 0, 0]);
    expect(themeVars(resolveTheme("sand"))["--accent"]).toBe("47 91 255");
    expect(accentPalette(resolveTheme("lilac"))).toEqual({ a: [124, 92, 255], b: [227, 107, 208] });
  });
});

describe("cardKind", () => {
  const facts = [{ label: "From", value: "LHR" }, { label: "To", value: "JFK" }, { label: "Seat", value: "14A" }];
  it("uses the declared kind when its data fits", () => {
    expect(cardKind(card({ kind: "travel", facts }))).toBe("travel");
    expect(cardKind(card({ kind: "note", body: "x" }))).toBe("note");
  });
  it("falls back to generic when data is missing or the kind is unknown", () => {
    expect(cardKind(card({ kind: "list" }))).toBe("generic");
    expect(cardKind(card({ kind: "travel" }))).toBe("generic");
    expect(cardKind(card({ kind: "weird" }))).toBe("generic");
  });
  it("infers list and travel without a kind", () => {
    expect(cardKind(card({ items: ["a"] }))).toBe("list");
    expect(cardKind(card({ icon: "train", facts }))).toBe("travel");
  });
  it("accepts arrays sent as JSON strings and drops junk", () => {
    expect(cardItems(card({ items: '["a"," ",3]' }))).toEqual(["a"]);
    expect(cardFacts(card({ facts: [{ label: "A", value: "1" }, { label: "", value: "x" }, null] }))).toEqual([{ label: "A", value: "1" }]);
  });
  it("reads a route from facts", () => {
    expect(route(card({ facts }))).toEqual({ from: "LHR", to: "JFK", rest: [{ label: "Seat", value: "14A" }] });
    expect(route(card({ facts: [{ label: "Seat", value: "1" }] }))).toBeNull();
  });
});

describe("card text helpers", () => {
  it("formats relative time both ways", () => {
    expect(relativeTime(3 * 3600_000, 0)).toBe("in 3h");
    expect(relativeTime(20 * 60_000, 0)).toBe("in 20 min");
    expect(relativeTime(0, 2 * 86400_000)).toBe("2 days ago");
    expect(relativeTime(10_000, 0)).toBe("now");
  });
  it("shows domains and only allows web links", () => {
    expect(domain("https://www.example.com/a")).toBe("example.com");
    expect(safeUrl("javascript:alert(1)")).toBeNull();
    expect(safeUrl("https://a.b")).toBe("https://a.b");
  });
});

describe("mediaPosition", () => {
  const m: Media = { access: true, active: true, position: 10_000, duration: 60_000, playing: true, speed: 1 };
  it("extrapolates while playing and clamps to duration", () => {
    expect(mediaPosition(m, 1000, 6000)).toBe(15_000);
    expect(mediaPosition(m, 0, 999_999)).toBe(60_000);
  });
  it("holds still when paused", () => {
    expect(mediaPosition({ ...m, playing: false }, 0, 50_000)).toBe(10_000);
  });
});

describe("terminal helpers", () => {
  it("decodes base64 to raw bytes, including split UTF-8", () => {
    expect(Array.from(decodeBase64("aGk="))).toEqual([104, 105]);
    expect(Array.from(decodeBase64("4g=="))).toEqual([0xe2]);
  });
  it("turns a key into its control code", () => {
    expect(withCtrl("c")).toBe("\x03");
    expect(withCtrl("[")).toBe("\x1b");
    expect(withCtrl("1")).toBe("1");
    expect(withCtrl("ab")).toBe("ab");
  });
});

describe("providers", () => {
  const p = (id: string, extra: Partial<Provider> = {}): Provider => ({ id, name: id, maker: "", installed: false, connected: false, selected: false, ...extra });
  it("puts featured providers first and keeps the rest in order", () => {
    expect(sortProviders([p("qwen"), p("gemini"), p("amp"), p("claude"), p("codex")]).map((x) => x.id)).toEqual(["claude", "codex", "gemini", "qwen", "amp"]);
  });
  it("needs setup until an AI is connected", () => {
    const s = (phase: OrbState["phase"], providers: Provider[] = []): OrbState => ({ phase, step: null, error: null, running: false, providers });
    expect(needsSetup(s("fresh"))).toBe(true);
    expect(needsSetup(s("login"))).toBe(true);
    expect(needsSetup(s("login", [p("claude", { connected: true })]))).toBe(false);
    expect(needsSetup(s("installing", [p("claude", { connected: true })]))).toBe(false);
    expect(needsSetup(s("ready"))).toBe(false);
  });
});

describe("prefs", () => {
  it("survives bad or partial storage", () => {
    expect(loadPrefs("{nope").theme).toBe("peach");
    expect(loadPrefs(null).background).toBe("axolotl");
    expect(loadPrefs('{"theme":"mint","readAloud":true}')).toMatchObject({ theme: "mint", readAloud: true });
  });
  it("normalizes and reorders widgets", () => {
    const w = normalizeWidgets([{ id: "clock", on: false }, { id: "bogus" }, { id: "clock" }]);
    expect(w.map((x) => x.id)).toEqual(["clock", ...WIDGET_IDS.filter((id) => id !== "clock")]);
    expect(w[0].on).toBe(false);
    expect(moveWidget(w, "clock", -1)).toBe(w);
    expect(moveWidget(w, "clock", 1).map((x) => x.id).slice(0, 2)).toEqual([w[1].id, "clock"]);
  });
  it("groups small widgets into rows", () => {
    expect(groupWidgets(["music", "clock", "battery", "prompts", "ai"], ["clock", "battery", "ai"])).toEqual([["music"], ["clock", "battery"], ["prompts"], ["ai"]]);
  });
});
