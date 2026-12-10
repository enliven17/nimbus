/** Browser mock of native Agents.kt: a couple of sample agents, runs that finish after a few seconds. ?agents=0 starts empty. */
import type { UserAgent } from "./native";

type Emit = (type: string, payload: unknown) => void;
const H = 3600_000;

const REPORT = `**3 new postings** since yesterday:

1. **Senior Frontend Engineer** at Hepsiburada, Istanbul (hybrid). [View posting](https://example.com/jobs/1)
2. **Staff Engineer, Web** at Getir, remote. [View posting](https://example.com/jobs/2)
3. **React Developer** at Trendyol, Istanbul. [View posting](https://example.com/jobs/3)`;

let agents: UserAgent[] = new URLSearchParams(location.search).get("agents") === "0" ? [] : [
  {
    id: "a1", name: "Job finder", avatar: "quill", role: "Find senior frontend roles in Istanbul or remote.", schedule: "daily 09:00,18:00",
    paused: false, running: false, unread: true, lastRun: Date.now() - 2 * H, next: Date.now() + 5 * H, created: Date.now() - 72 * H,
    history: [
      { at: Date.now() - 2 * H, ok: true, text: REPORT },
      { at: Date.now() - 26 * H, ok: true, text: "Nothing new today." },
      { at: Date.now() - 50 * H, ok: false, text: "Skipped: battery saver was on." },
    ],
  },
  {
    id: "a2", name: "News digest", avatar: "pip", role: "Tech news digest.", schedule: "every 3h",
    paused: false, running: true, unread: false, next: Date.now() + 3 * H, created: Date.now() - 10 * H, history: [],
  },
];

const push = (emit: Emit) => emit("agents", JSON.stringify(agents));
const edit = (id: string, fn: (a: UserAgent) => UserAgent) => { agents = agents.map((a) => (a.id === id ? fn(a) : a)); };

/** Native's lenient parser, roughly: specs pass through, a few plain phrases are understood. */
export function parseSchedule(text: string): string {
  const t = text.trim().toLowerCase();
  if (/^(daily|weekdays) \d{2}:\d{2}(,\d{2}:\d{2})*$/.test(t) || /^every \d{1,3}h$/.test(t)) return t;
  const hours = t.match(/every (\d{1,3}) ?h(ours?)?/);
  if (hours && +hours[1] >= 1 && +hours[1] <= 168) return `every ${hours[1]}h`;
  const times = [...t.matchAll(/(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/g)].map(([, h, m = "00", ap]) => {
    const hh = (+h % 12) + (ap === "pm" ? 12 : ap === "am" ? 0 : +h >= 12 ? 12 : 0);
    return `${String(hh).padStart(2, "0")}:${m}`;
  });
  return times.length ? `${/weekday/.test(t) ? "weekdays" : "daily"} ${times.join(",")}` : "";
}

function finish(emit: Emit, id: string) {
  edit(id, (a) => ({ ...a, running: false, unread: true, lastRun: Date.now(), history: [{ at: Date.now(), ok: true, text: REPORT }, ...a.history].slice(0, 15) }));
  push(emit);
}

export const agentsBridge = (emit: Emit) => ({
  agents: () => JSON.stringify(agents),
  addAgent: (json: string) => {
    const d = JSON.parse(json);
    if (!d.name?.trim() || !d.role?.trim()) return "Give it a name and a job";
    if (!parseSchedule(d.schedule ?? "")) return "That schedule was not understood";
    agents = [...agents, { ...d, schedule: parseSchedule(d.schedule), id: "a" + Date.now(), paused: false, running: false, unread: false, next: Date.now() + 4 * H, created: Date.now(), history: [] }];
    push(emit);
    return "";
  },
  updateAgent: (id: string, json: string) => {
    const d = JSON.parse(json);
    if (!parseSchedule(d.schedule ?? "")) return "That schedule was not understood";
    edit(id, (a) => ({ ...a, ...d, schedule: parseSchedule(d.schedule) }));
    push(emit);
    return "";
  },
  removeAgent: (id: string) => { agents = agents.filter((a) => a.id !== id); push(emit); },
  pauseAgent: (id: string, paused: boolean) => { edit(id, (a) => ({ ...a, paused, next: paused ? null : Date.now() + 4 * H })); push(emit); },
  runAgent: (id: string) => {
    edit(id, (a) => ({ ...a, running: true }));
    push(emit);
    setTimeout(() => finish(emit, id), 4000);
  },
  agentSeen: (id: string) => { edit(id, (a) => ({ ...a, unread: false })); push(emit); },
  parseSchedule,
});
