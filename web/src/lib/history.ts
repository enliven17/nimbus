import type { Run } from "../run";

/** Past conversations, kept on this phone only. The AI session itself is not restored, just the transcript. */
export interface SavedChat {
  id: string;
  title: string;
  at: number;
  bot: string | null;
  runs: Run[];
}

const KEY = "orb.chats";
const MAX_CHATS = 30;
const MAX_RUNS = 40;

export const chatTitle = (runs: Run[]) => {
  const first = runs.find((r) => r.prompt)?.prompt.trim().replace(/\s+/g, " ") ?? "Chat";
  return first.length > 60 ? first.slice(0, 59) + "…" : first;
};

/** Finished turns only, without debug noise; a card still waiting can never be answered from history. */
const slim = (runs: Run[]): Run[] =>
  runs.slice(-MAX_RUNS).map(({ lastLog: _, ...r }) => ({
    ...r,
    status: r.status === "working" ? "error" : r.status,
    confirms: r.confirms?.map((c) => (c.state === "waiting" ? { ...c, state: "timeout" as const } : c)),
  }));

/** Newest first; the same chat id replaces its older copy. */
export function upsertChat(list: SavedChat[], chat: SavedChat): SavedChat[] {
  return [chat, ...list.filter((c) => c.id !== chat.id)].slice(0, MAX_CHATS);
}

export function loadChats(): SavedChat[] {
  try {
    const data = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(data) ? data.filter((c) => c && typeof c.id === "string" && Array.isArray(c.runs)) : [];
  } catch {
    return [];
  }
}

export function saveChat(id: string, runs: Run[], bot: string | null, at = Date.now()) {
  if (!runs.some((r) => r.prompt)) return;
  const chat = { id, title: chatTitle(runs), at, bot, runs: slim(runs) };
  try {
    localStorage.setItem(KEY, JSON.stringify(upsertChat(loadChats(), chat)));
  } catch {
    // storage full: history is a convenience, the live chat keeps working
  }
}

export function deleteChat(id: string) {
  localStorage.setItem(KEY, JSON.stringify(loadChats().filter((c) => c.id !== id)));
}

const DAY = 86_400_000;

/** "Today", "Yesterday", "Monday" within the week, then "3 Mar". */
export function chatDate(at: number, now = Date.now()): string {
  const start = new Date(now).setHours(0, 0, 0, 0);
  if (at >= start) return "Today";
  if (at >= start - DAY) return "Yesterday";
  const d = new Date(at);
  if (at >= start - 6 * DAY) return d.toLocaleDateString(undefined, { weekday: "long" });
  return d.toLocaleDateString(undefined, { day: "numeric", month: "short", year: d.getFullYear() === new Date(now).getFullYear() ? undefined : "numeric" });
}
