import { stripPersona } from "./lib/bots";
/** Agent events from Kotlin -> the conversation the sheet renders. Pure, so it is unit tested. */

export interface Step {
  id: string;
  name: string;
  input: Record<string, unknown>;
  status: "running" | "ok" | "error";
}

export interface Run {
  prompt: string;
  steps: Step[];
  text: string;
  status: "working" | "done" | "error";
  error?: string;
  lastLog?: string;
}

export type AgentEvent =
  | { type: "begin"; prompt: string }
  | { type: "start"; session: string }
  | { type: "tool"; id: string; name: string; input: Record<string, unknown> }
  | { type: "tool_done"; id: string; ok: boolean }
  | { type: "delta"; text: string }
  | { type: "log"; text: string }
  | { type: "done"; ok: boolean; text: string }
  | { type: "error"; text: string }
  | { type: "terminal"; command: string; provider: string }
  | { type: "reset" };

/** Claude Code's own bookkeeping tools, not something the user asked for. */
const INTERNAL = new Set(["ToolSearch", "TodoWrite", "TodoRead", "Task", "ExitPlanMode"]);

const updateLast = (runs: Run[], fn: (r: Run) => Run): Run[] =>
  runs.length ? [...runs.slice(0, -1), fn(runs[runs.length - 1])] : runs;

export function reduceRuns(runs: Run[], e: AgentEvent): Run[] {
  switch (e.type) {
    case "reset":
      return [];
    case "begin":
      return [...runs, { prompt: stripPersona(e.prompt), steps: [], text: "", status: "working" }];
    case "tool":
      if (INTERNAL.has(e.name)) return runs;
      return updateLast(runs, (r) => ({
        ...r,
        // a new tool call after some text starts a new paragraph
        text: r.text && !r.text.endsWith("\n\n") ? r.text + "\n\n" : r.text,
        steps: [...r.steps, { id: e.id, name: e.name, input: e.input ?? {}, status: "running" }],
      }));
    case "tool_done":
      return updateLast(runs, (r) => ({
        ...r,
        steps: r.steps.map((s) => (s.id === e.id ? { ...s, status: e.ok ? "ok" : "error" } : s)),
      }));
    case "delta":
      return updateLast(runs, (r) => ({ ...r, text: r.text + e.text }));
    case "log":
      return updateLast(runs, (r) => ({ ...r, lastLog: e.text }));
    case "done":
      return updateLast(runs, (r) => ({
        ...r,
        text: (r.text || (e.ok ? e.text : "")).trim(),
        status: e.ok ? "done" : "error",
        error: e.ok ? undefined : e.text || r.lastLog || "Something went wrong",
        steps: r.steps.map((s) => (s.status === "running" ? { ...s, status: e.ok ? "ok" : "error" } : s)),
      }));
    case "error":
      return runs.length && runs[runs.length - 1].status === "working"
        ? updateLast(runs, (r) => ({ ...r, status: "error", error: e.text }))
        : [...runs, { prompt: "", steps: [], text: "", status: "error", error: e.text }];
    default:
      return runs;
  }
}

const str = (v: unknown) => (typeof v === "string" || typeof v === "number" ? String(v) : "");
const pad = (n: unknown) => String(n ?? 0).padStart(2, "0");

/** Human label for a tool call, as shown in the step list. */
export function describe(s: Pick<Step, "name" | "input">): string {
  const i = s.input;
  switch (s.name) {
    case "open_app": return `Open ${str(i.app)}`;
    case "list_apps": return "Look through your apps";
    case "open_url": return `Open ${str(i.url).replace(/^https?:\/\//, "").slice(0, 40)}`;
    case "set_alarm": return `Set alarm for ${pad(i.hour)}:${pad(i.minute)}`;
    case "set_timer": return `Start a ${Math.round(Number(i.seconds) / 60) || 1} min timer`;
    case "add_calendar_event": return `Add "${str(i.title)}" to calendar`;
    case "call": return `Call ${str(i.number)}`;
    case "message": return `Text ${str(i.number)}`;
    case "open_settings": return `Open ${str(i.page)} settings`;
    case "device_status": return "Check the phone";
    case "show_card": return `Pin "${str(i.title)}"`;
    case "list_cards": return "Read pinned cards";
    case "remove_card": return "Remove a card";
    case "WebSearch": return `Search the web for "${str(i.query)}"`;
    case "WebFetch": return `Read ${str(i.url).replace(/^https?:\/\//, "").slice(0, 40)}`;
    default: return s.name.replace(/_/g, " ");
  }
}
