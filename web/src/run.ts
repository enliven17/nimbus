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
  /** Confirmation cards the agent waited on during this run, in order. */
  confirms?: Confirm[];
}

export interface Ask {
  id: string;
  title: string;
  rows: [string, string][];
  text: string | null;
  button: string;
}

/** "yes"/"no" once answered, "timeout" when native gave up waiting. */
export interface Confirm extends Ask {
  state: "waiting" | "yes" | "no" | "timeout";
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
  | { type: "reset" }
  | { type: "load"; runs: Run[] }
  | { type: "confirm"; ask: Ask }
  | { type: "confirm_answer"; id: string; ok: boolean }
  | { type: "confirm_done"; id: string };

/** Claude Code's own bookkeeping tools, not something the user asked for. */
const INTERNAL = new Set(["ToolSearch", "TodoWrite", "TodoRead", "Task", "ExitPlanMode"]);

const updateLast = (runs: Run[], fn: (r: Run) => Run): Run[] =>
  runs.length ? [...runs.slice(0, -1), fn(runs[runs.length - 1])] : runs;

const settle = (runs: Run[], id: string, state: Confirm["state"]): Run[] =>
  updateLast(runs, (r) => ({
    ...r,
    confirms: r.confirms?.map((c) => (c.id === id && c.state === "waiting" ? { ...c, state } : c)),
  }));

export function reduceRuns(runs: Run[], e: AgentEvent): Run[] {
  switch (e.type) {
    case "reset":
      return [];
    case "load":
      return e.runs;
    case "confirm": {
      // only a run in progress owns the card; otherwise it floats over home on its own
      const last = runs[runs.length - 1];
      if (last?.status !== "working") return runs;
      return updateLast(runs, (r) => ({ ...r, confirms: [...(r.confirms ?? []), { ...e.ask, state: "waiting" }] }));
    }
    case "confirm_answer":
      return settle(runs, e.id, e.ok ? "yes" : "no");
    case "confirm_done":
      return settle(runs, e.id, "timeout");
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

const str = (v: unknown, max = 32) => {
  const t = typeof v === "string" || typeof v === "number" ? String(v).trim() : "";
  return t.length > max ? t.slice(0, max - 1) + "…" : t;
};
const pad = (n: unknown) => String(n ?? 0).padStart(2, "0");
const host = (v: unknown) => str(String(v ?? "").replace(/^https?:\/\/(www\.)?/, "").split("/")[0]);
const APPS: Record<string, string> = { whatsapp: "WhatsApp", sms: "Messages", telegram: "Telegram" };
const via = (v: unknown) => APPS[String(v).toLowerCase()] ?? str(v);

/** [finished, in progress] labels. Short verbs only: never message bodies, typed text or tool JSON. */
const LABELS: Record<string, (i: Record<string, unknown>) => [string, string]> = {
  open_app: (i) => [`Opened ${str(i.app)}`, `Opening ${str(i.app)}`],
  list_apps: () => ["Looked through your apps", "Looking through your apps"],
  open_url: (i) => [`Opened ${host(i.url)}`, `Opening ${host(i.url)}`],
  set_alarm: (i) => [`Set an alarm for ${pad(i.hour)}:${pad(i.minute)}`, `Setting an alarm for ${pad(i.hour)}:${pad(i.minute)}`],
  set_timer: (i) => { const m = Math.round(Number(i.seconds) / 60) || 1; return [`Started a ${m} min timer`, `Starting a ${m} min timer`]; },
  add_calendar_event: (i) => [`Added ${str(i.title)} to your calendar`, `Adding ${str(i.title)} to your calendar`],
  call: (i) => [`Called ${str(i.to ?? i.number)}`, `Calling ${str(i.to ?? i.number)}`],
  send_message: (i) => [`Messaged ${str(i.to)} on ${via(i.app)}`, `Messaging ${str(i.to)} on ${via(i.app)}`],
  contacts_search: (i) => [`Found contact ${str(i.query)}`, `Looking for ${str(i.query)}`],
  ask_user: () => ["Asked you first", "Waiting for your answer"],
  screen: () => ["Read the screen", "Reading the screen"],
  tap: (i) => (i.text ? [`Tapped ${str(i.text, 24)}`, `Tapping ${str(i.text, 24)}`] : ["Tapped the screen", "Tapping the screen"]),
  type: () => ["Typed some text", "Typing"],
  press: (i) => [`Pressed ${str(i.key)}`, `Pressing ${str(i.key)}`],
  scroll: (i) => [`Scrolled ${str(i.direction)}`, `Scrolling ${str(i.direction)}`],
  wait_for: () => ["Waited for the screen", "Waiting for the screen"],
  remember: () => ["Saved that for later", "Saving that for later"],
  recall: () => ["Checked what I know about you", "Checking what I know about you"],
  forget: () => ["Forgot a saved fact", "Forgetting a saved fact"],
  routine_add: (i) => [`Scheduled ${str(i.name)}`, `Scheduling ${str(i.name)}`],
  routine_list: () => ["Checked your routines", "Checking your routines"],
  routine_remove: () => ["Removed a routine", "Removing a routine"],
  open_settings: (i) => [`Opened ${str(i.page)} settings`, `Opening ${str(i.page)} settings`],
  device_status: () => ["Checked the phone", "Checking the phone"],
  media: (i) => (!i.action || i.action === "status" ? ["Checked what is playing", "Checking what is playing"] : ["Controlled the music", "Controlling the music"]),
  notifications: () => ["Read your notifications", "Reading your notifications"],
  show_card: (i) => [`Pinned ${str(i.title)}`, `Pinning ${str(i.title)}`],
  list_cards: () => ["Read pinned cards", "Reading pinned cards"],
  remove_card: () => ["Removed a card", "Removing a card"],
  WebSearch: (i) => [`Searched for ${str(i.query)}`, `Searching for ${str(i.query)}`],
  WebFetch: (i) => [`Read ${host(i.url)}`, `Reading ${host(i.url)}`],
};

/** Human label for a tool call. `live` gives the in-progress form shown next to the spinner. */
export function describe(s: Pick<Step, "name" | "input">, live = false): string {
  const label = LABELS[s.name]?.(s.input ?? {}) ?? ["Used your phone", "Working on your phone"];
  return label[live ? 1 : 0];
}
