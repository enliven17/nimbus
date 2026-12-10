/** Pure helpers for the app pages: usage order, the user's folders, paging and dock defaults. */
import type { App } from "../native";
import type { IconSize, UserFolder } from "./prefs";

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

/** The user's folders first (only ones with installed apps), then every other app, each ordered by use. */
export function buildTiles(apps: App[], counts: Record<string, number>, folders: UserFolder[] = []): Tile[] {
  const byPkg = new Map(apps.map((a) => [a.pkg, a]));
  const made: Folder[] = folders
    .map((f) => ({ kind: "folder" as const, id: f.id, name: f.name, apps: byUse(f.apps.flatMap((p) => byPkg.get(p) ?? []), counts) }))
    .filter((f) => f.apps.length > 0);
  const used = (f: Folder) => f.apps.reduce((s, a) => s + (counts[a.pkg] ?? 0), 0);
  made.sort((a, b) => used(b) - used(a) || a.name.localeCompare(b.name));
  const inFolder = new Set(made.flatMap((f) => f.apps.map((a) => a.pkg)));
  const loose = byUse(apps.filter((a) => !inFolder.has(a.pkg)), counts).map((app) => ({ kind: "app" as const, app }));
  return [...made, ...loose];
}

/** Moves an app into a folder (an existing id, or a new folder with `name`). An app lives in one folder at most. */
export function addToFolder(folders: UserFolder[], pkg: string, target: { id: string } | { name: string }, newId: string): UserFolder[] {
  const without = folders.map((f) => ({ ...f, apps: f.apps.filter((p) => p !== pkg) }));
  const next = "id" in target
    ? without.map((f) => (f.id === target.id ? { ...f, apps: [...f.apps, pkg] } : f))
    : [...without, { id: newId, name: target.name.trim().slice(0, 24) || "Folder", apps: [pkg] }];
  return next.filter((f) => f.apps.length > 0);
}

export const renameFolder = (folders: UserFolder[], id: string, name: string): UserFolder[] =>
  folders.map((f) => (f.id === id ? { ...f, name: name.trim().slice(0, 24) || f.name } : f));

export const ungroupFolder = (folders: UserFolder[], id: string): UserFolder[] => folders.filter((f) => f.id !== id);

export const removeFromFolders = (folders: UserFolder[], pkg: string): UserFolder[] =>
  folders.map((f) => ({ ...f, apps: f.apps.filter((p) => p !== pkg) })).filter((f) => f.apps.length > 0);

/** Target cell width per icon size: Large gives 4 columns on a typical phone, Medium 5, Small 6. */
const CELL: Record<IconSize, number> = { small: 54, medium: 64, large: 80 };
const ICON_MAX: Record<IconSize, number> = { small: 48, medium: 56, large: 66 };
/** Label line plus the gaps around icon and label. */
const CELL_EXTRA = 40;

/** Columns, rows and icon size that fill a page of `w` x `h` CSS px; rows then stretch to share any spare height. */
export function gridFor(w: number, h: number, size: IconSize) {
  const cols = Math.min(8, Math.max(3, Math.floor(w / CELL[size])));
  const icon = Math.round(Math.min(ICON_MAX[size], (w / cols) * 0.66));
  const rows = Math.min(8, Math.max(3, Math.floor(h / (icon + CELL_EXTRA))));
  return { cols, rows, icon };
}

/** Dock icon per size, so the five slots still fit a 320px screen at Large. */
export const DOCK_ICON: Record<IconSize, number> = { small: 36, medium: 40, large: 44 };

/** Where the page indicator sits, 0..1, from a scroll position (negative in right to left layouts). */
export function pageFraction(scrollLeft: number, scrollWidth: number, clientWidth: number) {
  const max = scrollWidth - clientWidth;
  return max > 0 ? Math.min(1, Math.abs(scrollLeft) / max) : 0;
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
