import { useSyncExternalStore } from "react";
import { native, on, type UserAgent } from "../native";

/** The user's background agents, kept in step with native's "agents" event. */
let list: UserAgent[] | null = null;
const subs = new Set<() => void>();
let off: (() => void) | null = null;

const read = (payload: unknown): UserAgent[] => {
  try {
    const data = typeof payload === "string" ? JSON.parse(payload) : payload;
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
};

function subscribe(fn: () => void) {
  subs.add(fn);
  off ??= on("agents", (p) => {
    list = read(p);
    subs.forEach((s) => s());
  });
  return () => {
    subs.delete(fn);
  };
}

const snapshot = () => (list ??= native.agents());

export const useAgents = () => useSyncExternalStore(subscribe, snapshot);

const clock = (t: string) => t.replace(/^0(\d)/, "$1");
const join = (xs: string[]) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);

/** "daily 09:00,18:00" -> "Every day at 9:00 and 18:00"; unknown specs come back as they are. */
export function describeSchedule(spec: string): string {
  const s = spec.trim();
  const times = s.match(/^(daily|weekdays)\s+([\d:,\s]+)$/);
  if (times) {
    const at = join(times[2].split(",").map((t) => clock(t.trim())).filter(Boolean));
    return times[1] === "daily" ? `Every day at ${at}` : `Weekdays at ${at}`;
  }
  const every = s.match(/^every\s+(\d+)h$/);
  if (every) return every[1] === "1" ? "Every hour" : `Every ${every[1]} hours`;
  return s;
}

export const SCHEDULE_PRESETS = [
  { label: "Every morning", spec: "daily 09:00" },
  { label: "Morning and evening", spec: "daily 09:00,18:00" },
  { label: "Weekdays 8:30", spec: "weekdays 08:30" },
  { label: "Every 3 hours", spec: "every 3h" },
  { label: "Every 6 hours", spec: "every 6h" },
] as const;

export interface Template { id: string; label: string; name: string; avatar: string; role: string; schedule: string }

/** Starting points; the [brackets] are for the user to fill in. */
export const TEMPLATES: Template[] = [
  {
    id: "jobs", label: "Job finder", name: "Job finder", avatar: "quill", schedule: "daily 09:00",
    role: "Find new job postings for a [role, e.g. senior frontend engineer] in [city or remote], [seniority]. Check [LinkedIn, Indeed, company career pages]. Report only postings you have not reported before, each with title, company, location and a link. If there is nothing new, say so in one line.",
  },
  {
    id: "news", label: "News digest", name: "News digest", avatar: "pip", schedule: "daily 08:00",
    role: "Give me a short digest of today's most important news about [topics, e.g. tech, Istanbul, football]. Five items at most, one or two sentences each, with a source link. Skip anything I already got in an earlier digest.",
  },
  {
    id: "price", label: "Price watcher", name: "Price watcher", avatar: "sable", schedule: "every 6h",
    role: "Check the price of [product] on [shops or links]. Tell me the current lowest price with a link, and say clearly if it dropped below [target price] since the last check.",
  },
  {
    id: "planner", label: "Daily planner", name: "Planner", avatar: "juniper", schedule: "weekdays 07:30",
    role: "Look at my calendar and notifications and plan my day: the fixed events, the three most important things to do, and when to fit them in. Keep it short and practical.",
  },
  {
    id: "research", label: "Research topic", name: "Researcher", avatar: "quill", schedule: "daily 18:00",
    role: "Follow [topic] and report what is new: papers, articles, releases or discussions from the last day, each with one line on why it matters and a link.",
  },
  { id: "custom", label: "Custom", name: "", avatar: "pip", schedule: "daily 09:00", role: "" },
];

/** Which agent screen is up: an agent's reports, or the editor (id null = a new agent). */
export interface AgentView { id: string | null; edit: boolean }
