import { describe, expect, it } from "vitest";
import { reduceRuns } from "../run";
import { avatarMood, DONE_MS, faceLines } from "./avatar";
import { BOTS, DEFAULT_BOT, findBot, stripPersona, withPersona } from "./bots";
import { headline } from "./headlines";
import { loadPrefs } from "./prefs";

describe("bots", () => {
  it("has 6 to 8 valid, distinct bots", () => {
    expect(BOTS.length).toBeGreaterThanOrEqual(6);
    expect(BOTS.length).toBeLessThanOrEqual(8);
    expect(new Set(BOTS.map((b) => b.id)).size).toBe(BOTS.length);
    expect(new Set(BOTS.map((b) => b.name)).size).toBe(BOTS.length);
    BOTS.forEach((b) => {
      expect(b.id).not.toBe(DEFAULT_BOT);
      expect(b.accent).toMatch(/^#[0-9a-f]{6}$/i);
      expect(b.face.mouth).toHaveLength(3);
      expect(b.lines.length).toBeGreaterThan(0);
      // the prefix parser stops at "]", and copy rules ban em dashes
      expect(b.persona + b.vibe + b.lines.join()).not.toMatch(/[\]—]/);
    });
  });
  it("finds bots and falls back to plain", () => {
    expect(findBot("quill")?.name).toBe("Quill");
    expect(findBot(DEFAULT_BOT)).toBeNull();
    expect(loadPrefs(JSON.stringify({ bot: "nope" })).bot).toBe(DEFAULT_BOT);
    expect(loadPrefs(JSON.stringify({ bot: "moss" })).bot).toBe("moss");
  });
});

describe("persona prefix", () => {
  it("prefixes only for a bot and strips back to the user text", () => {
    expect(withPersona("hi", null)).toBe("hi");
    BOTS.forEach((b) => {
      const sent = withPersona("set an alarm\n\nfor 7", b);
      expect(sent.startsWith(`[Speak as ${b.name}:`)).toBe(true);
      expect(stripPersona(sent)).toBe("set an alarm\n\nfor 7");
    });
    expect(stripPersona("[not a persona] hello")).toBe("[not a persona] hello");
  });
  it("shows only the user text in the chat bubble", () => {
    const runs = reduceRuns([], { type: "begin", prompt: withPersona("hello", BOTS[0]) });
    expect(runs[0].prompt).toBe("hello");
  });
});

describe("avatar", () => {
  it("follows the conversation", () => {
    expect(avatarMood(undefined, 0, 0)).toBe("idle");
    expect(avatarMood({ status: "working", text: "" }, 0, 0)).toBe("thinking");
    expect(avatarMood({ status: "working", text: "Hi" }, 0, 0)).toBe("talking");
    expect(avatarMood({ status: "error", text: "" }, 0, 0)).toBe("error");
    expect(avatarMood({ status: "done", text: "Hi" }, 1000, 0)).toBe("done");
    expect(avatarMood({ status: "done", text: "Hi" }, DONE_MS + 1, 0)).toBe("idle");
  });
  it("draws faces of a steady width for every mood and gaze", () => {
    BOTS.forEach((b) => {
      const widths = new Set<number>();
      for (const mood of ["idle", "thinking", "talking", "done", "error"] as const) {
        for (const look of [-1, 0, 1]) {
          for (const blink of [false, true]) {
            const f = faceLines(b.face, { mood, blink, look, tick: look + 1 });
            widths.add(f.eyes.length).add(f.mouth.length);
          }
        }
      }
      expect([...widths]).toEqual([9]);
    });
  });
  it("blinks, smiles, talks and thinks", () => {
    const face = findBot("pip")!.face;
    expect(faceLines(face, { mood: "idle", blink: true, look: 0, tick: 0 }).eyes).toBe("( -   - )");
    expect(faceLines(face, { mood: "done", blink: false, look: 0, tick: 0 }).eyes).toContain("^");
    const talk = [0, 1].map((tick) => faceLines(face, { mood: "talking", blink: false, look: 0, tick }).mouth);
    expect(talk[0]).not.toBe(talk[1]);
    expect(faceLines(face, { mood: "thinking", blink: false, look: 0, tick: 2 }).dots).toBe("...");
    expect(faceLines(findBot("bess")!.face, { mood: "idle", blink: true, look: 0, tick: 0 }).eyes).toContain("#");
  });
});

describe("bot headlines", () => {
  it("sometimes speaks in the bot's voice", () => {
    const bot = findBot("zuzu")!;
    const ctx = { hour: 10, weekend: false, name: "", provider: "", cards: 0, running: false, artist: "", battery: 80, charging: false, botLines: bot.lines };
    const titles = Array.from({ length: 40 }, (_, s) => headline(ctx, s).title);
    expect(titles.some((t) => bot.lines.includes(t))).toBe(true);
    expect(titles.every((t) => bot.lines.includes(t))).toBe(false);
  });
});
