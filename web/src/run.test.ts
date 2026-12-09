import { describe as suite, expect, it } from "vitest";
import { describe, reduceRuns, type AgentEvent, type Run } from "./run";

const play = (events: AgentEvent[]) => events.reduce<Run[]>(reduceRuns, []);

suite("reduceRuns", () => {
  it("builds a run from tool calls and streamed text", () => {
    const [run] = play([
      { type: "begin", prompt: "wake me at 7" },
      { type: "delta", text: "Sure." },
      { type: "tool", id: "t1", name: "set_alarm", input: { hour: 7, minute: 0 } },
      { type: "tool_done", id: "t1", ok: true },
      { type: "delta", text: "Alarm set." },
      { type: "done", ok: true, text: "Alarm set." },
    ]);
    expect(run.status).toBe("done");
    expect(run.text).toBe("Sure.\n\nAlarm set.");
    expect(run.steps).toEqual([{ id: "t1", name: "set_alarm", input: { hour: 7, minute: 0 }, status: "ok" }]);
  });

  it("uses the result text when nothing streamed", () => {
    const [run] = play([{ type: "begin", prompt: "x" }, { type: "done", ok: true, text: "Hello" }]);
    expect(run.text).toBe("Hello");
  });

  it("marks failures and unfinished steps", () => {
    const [run] = play([
      { type: "begin", prompt: "x" },
      { type: "tool", id: "t1", name: "open_app", input: { app: "Maps" } },
      { type: "log", text: "Invalid API key" },
      { type: "done", ok: false, text: "" },
    ]);
    expect(run.status).toBe("error");
    expect(run.error).toBe("Invalid API key");
    expect(run.steps[0].status).toBe("error");
  });

  it("keeps earlier runs and records errors without a run", () => {
    const runs = play([
      { type: "begin", prompt: "a" },
      { type: "done", ok: true, text: "A" },
      { type: "error", text: "Connect Claude first" },
    ]);
    expect(runs).toHaveLength(2);
    expect(runs[1].error).toBe("Connect Claude first");
  });
});

suite("describe", () => {
  it("labels tools for people", () => {
    expect(describe({ name: "set_alarm", input: { hour: 7, minute: 5 } })).toBe("Set an alarm for 07:05");
    expect(describe({ name: "open_url", input: { url: "https://maps.google.com/x" } })).toBe("Opened maps.google.com");
    expect(describe({ name: "open_app", input: { app: "WhatsApp" } }, true)).toBe("Opening WhatsApp");
    expect(describe({ name: "some_tool", input: {} })).toBe("Used your phone");
  });
  it("never shows what is being sent or typed", () => {
    const body = "Running 10 min late";
    expect(describe({ name: "send_message", input: { app: "whatsapp", to: "Melis", text: body } })).toBe("Messaged Melis on WhatsApp");
    expect(describe({ name: "type", input: { text: body } })).not.toContain(body);
    expect(describe({ name: "tap", input: { text: "Send" } })).toBe("Tapped Send");
  });
});

suite("reset", () => {
  it("clears the conversation", () => {
    expect(play([{ type: "begin", prompt: "a" }, { type: "reset" }])).toEqual([]);
  });
});

suite("internal tools", () => {
  it("are left out of the steps", () => {
    const [run] = play([{ type: "begin", prompt: "x" }, { type: "tool", id: "t0", name: "ToolSearch", input: {} }, { type: "tool_done", id: "t0", ok: true }]);
    expect(run.steps).toEqual([]);
  });
});
