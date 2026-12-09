/** Pure helpers for the app pages: usage order, automatic folders, paging and dock defaults. */
import type { App } from "../native";

export const FOLDER_LABELS: Record<string, string> = {
  games: "Games", music: "Music", video: "Video", photos: "Photos", social: "Social",
  news: "News", travel: "Travel", work: "Work", tools: "Tools", system: "System",
};

export interface Folder {
  kind: "folder";
  id: string;
  name: string;
  apps: App[];
}

export type Tile = Folder | { kind: "app"; app: App };

/** Most launched first, then A to Z. */
export function byUse(apps: App[], counts: Record<string, number>): App[] {
  return [...apps].sort((a, b) => (counts[b.pkg] ?? 0) - (counts[a.pkg] ?? 0) || a.label.localeCompare(b.label));
}

/** Folders (categories with 2+ apps) first, then loose apps, each ordered by use. */
export function buildTiles(apps: App[], counts: Record<string, number>, names: Record<string, string> = {}): Tile[] {
  const groups = new Map<string, App[]>();
  apps.forEach((a) => {
    const c = a.category && FOLDER_LABELS[a.category] ? a.category : "";
    if (c) groups.set(c, [...(groups.get(c) ?? []), a]);
  });
  const folders: Folder[] = [...groups.entries()]
    .filter(([, list]) => list.length >= 2)
    .map(([id, list]) => ({ kind: "folder" as const, id, name: names[id] || FOLDER_LABELS[id], apps: byUse(list, counts) }));
  const used = (f: Folder) => f.apps.reduce((s, a) => s + (counts[a.pkg] ?? 0), 0);
  folders.sort((a, b) => used(b) - used(a) || a.name.localeCompare(b.name));
  const inFolder = new Set(folders.flatMap((f) => f.apps.map((a) => a.pkg)));
  const loose = byUse(apps.filter((a) => !inFolder.has(a.pkg)), counts).map((app) => ({ kind: "app" as const, app }));
  return [...folders, ...loose];
}

export function paginate<T>(items: T[], perPage: number): T[][] {
  const size = Math.max(1, perPage);
  return Array.from({ length: Math.max(1, Math.ceil(items.length / size)) }, (_, i) => items.slice(i * size, (i + 1) * size));
}

const DOCK_GUESSES: RegExp[] = [
  /dialer|\.phone$|^phone$|contacts\.phone/i,
  /messag|\.mms|sms/i,
  /camera/i,
  /chrome|browser|firefox|internet|opera|brave|edge/i,
  /maps|spotify/i,
];

/** Five sensible dock apps: phone, messages, camera, a browser, maps or music, when installed. */
export function defaultDock(apps: App[]): string[] {
  const picked: string[] = [];
  DOCK_GUESSES.forEach((re) => {
    const hit = apps.find((a) => !picked.includes(a.pkg) && (re.test(a.pkg) || re.test(a.label)));
    if (hit) picked.push(hit.pkg);
  });
  return picked;
}

/** Puts an app in the dock: into a free slot, else in place of the last one. */
export function addToDock(dock: string[], pkg: string, max = 5): string[] {
  if (dock.includes(pkg)) return dock;
  return dock.length < max ? [...dock, pkg] : [...dock.slice(0, max - 1), pkg];
}

export function setDockSlot(dock: string[], slot: number, pkg: string): string[] {
  const without = dock.map((p) => (p === pkg ? "" : p));
  const next = [...without];
  next[slot] = pkg;
  return next.filter((p, i) => p || i < slot).slice(0, 5);
}

const LAUNCH_KEY = "orb.launches";

export function launchCounts(): Record<string, number> {
  try {
    return JSON.parse(localStorage.getItem(LAUNCH_KEY) ?? "{}") as Record<string, number>;
  } catch {
    return {};
  }
}

export function recordLaunch(pkg: string) {
  const counts = launchCounts();
  try {
    localStorage.setItem(LAUNCH_KEY, JSON.stringify({ ...counts, [pkg]: (counts[pkg] ?? 0) + 1 }));
  } catch {
    // counting is best effort
  }
}
