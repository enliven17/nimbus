import { findBot } from "./bots";
/** User preferences kept in localStorage and shared through a tiny external store. */
import { useSyncExternalStore } from "react";
import { DEFAULT_THEME, THEME_CHOICES, type ThemeId } from "./theme";

export type WidgetId = "notifications" | "music" | "usage" | "clock" | "battery" | "ai" | "terminal";
export type IconSize = "small" | "medium" | "large";
export type UsageView = "both" | "session" | "week" | "off";

export interface WidgetPref {
  id: WidgetId;
  on: boolean;
}

export interface UserFolder {
  id: string;
  name: string;
  apps: string[];
}

export interface Prefs {
  theme: ThemeId;
  /** "gradient" or an ASCII creature id. */
  background: string;
  widgets: WidgetPref[];
  readAloud: boolean;
  usage: UsageView;
  moveWithMusic: boolean;
  themedIcons: boolean;
  /** App icon size in the Apps screen and the dock. */
  iconSize: IconSize;
  /** Package names in the dock, in order. Empty means "pick defaults". */
  dock: string[];
  /** Folders the user made in the apps screen. */
  folders: UserFolder[];
  /** Bumped when a default changes for existing users. */
  prefsVersion: number;
  /** The notification access card stays hidden until this time. */
  accessCardHiddenUntil: number;
  /** The phone control card stays hidden until this time. */
  controlCardHiddenUntil: number;
  /** What to call the person; optional. */
  name: string;
  /** The soft "what should we call you" prompt was answered or dismissed. */
  nameAsked: boolean;
  /** Active Nimbus Bot id, or "default". */
  bot: string;
}

export const WIDGET_IDS: WidgetId[] = ["notifications", "music", "usage", "clock", "battery", "ai", "terminal"];
const USAGE_VIEWS: UsageView[] = ["both", "session", "week", "off"];

const PREFS_VERSION = 3;

export const DEFAULT_PREFS: Prefs = {
  theme: DEFAULT_THEME,
  background: "axolotl",
  widgets: WIDGET_IDS.map((id) => ({ id, on: true })),
  readAloud: false,
  usage: "both",
  moveWithMusic: true,
  themedIcons: true,
  iconSize: "large",
  dock: [],
  folders: [],
  prefsVersion: PREFS_VERSION,
  accessCardHiddenUntil: 0,
  controlCardHiddenUntil: 0,
  name: "",
  nameAsked: false,
  bot: "default",
};

const KEY = "orb.prefs";

/** Parses stored prefs, keeping what is valid and filling the rest with defaults. */
export function loadPrefs(raw: string | null): Prefs {
  let data: Partial<Prefs> = {};
  try {
    data = raw ? (JSON.parse(raw) as Partial<Prefs>) : {};
  } catch {
    data = {};
  }
  const theme = THEME_CHOICES.some((t) => t.id === data.theme) ? (data.theme as ThemeId) : DEFAULT_PREFS.theme;
  const background = typeof data.background === "string" && data.background ? data.background : DEFAULT_PREFS.background;
  return {
    theme,
    background,
    widgets: normalizeWidgets(data.widgets),
    readAloud: data.readAloud === true,
    usage: USAGE_VIEWS.includes(data.usage as UsageView) ? (data.usage as UsageView) : "both",
    moveWithMusic: data.moveWithMusic !== false,
    // v3: the setting now means "themed dock icons" and is on by default, so older saves start with it on once
    themedIcons: (data.prefsVersion ?? 1) >= 3 ? data.themedIcons !== false : true,
    iconSize: (["small", "medium", "large"] as const).find((s) => s === data.iconSize) ?? "large",
    dock: Array.isArray(data.dock) ? data.dock.filter((p): p is string => typeof p === "string").slice(0, 5) : [],
    folders: normalizeFolders(data.folders),
    prefsVersion: PREFS_VERSION,
    accessCardHiddenUntil: typeof data.accessCardHiddenUntil === "number" ? data.accessCardHiddenUntil : 0,
    controlCardHiddenUntil: typeof data.controlCardHiddenUntil === "number" ? data.controlCardHiddenUntil : 0,
    name: typeof data.name === "string" ? data.name.slice(0, 40) : "",
    nameAsked: data.nameAsked === true,
    bot: typeof data.bot === "string" && findBot(data.bot) ? data.bot : "default",
  };
}

function normalizeFolders(list: unknown): UserFolder[] {
  if (!Array.isArray(list)) return [];
  return list
    .filter((f): f is UserFolder => !!f && typeof f.id === "string" && typeof f.name === "string" && Array.isArray(f.apps))
    .map((f) => ({ id: f.id, name: f.name.slice(0, 24), apps: f.apps.filter((p): p is string => typeof p === "string") }))
    .filter((f) => f.apps.length > 0);
}

/** Drops unknown or repeated widgets and appends any new ones, so old saves stay usable. */
export function normalizeWidgets(list: unknown): WidgetPref[] {
  const valid = Array.isArray(list)
    ? list.filter((w): w is WidgetPref => !!w && WIDGET_IDS.includes((w as WidgetPref).id))
    : [];
  const unique = valid.filter((w, i) => valid.findIndex((v) => v.id === w.id) === i).map((w) => ({ id: w.id, on: w.on !== false }));
  const missing = WIDGET_IDS.filter((id) => !unique.some((w) => w.id === id)).map((id) => ({ id, on: true }));
  return [...unique, ...missing];
}

export function moveWidget(list: WidgetPref[], id: WidgetId, by: -1 | 1): WidgetPref[] {
  const i = list.findIndex((w) => w.id === id);
  const j = i + by;
  if (i < 0 || j < 0 || j >= list.length) return list;
  const next = [...list];
  [next[i], next[j]] = [next[j], next[i]];
  return next;
}

export function toggleWidget(list: WidgetPref[], id: WidgetId): WidgetPref[] {
  return list.map((w) => (w.id === id ? { ...w, on: !w.on } : w));
}

const read = () => {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
};

let current = loadPrefs(read());
const subs = new Set<() => void>();

export function getPrefs() {
  return current;
}

export function setPrefs(patch: Partial<Prefs>) {
  current = { ...current, ...patch };
  try {
    localStorage.setItem(KEY, JSON.stringify(current));
  } catch {
    // storage full or blocked: keep the in-memory value for this session
  }
  subs.forEach((fn) => fn());
}

const subscribe = (fn: () => void) => {
  subs.add(fn);
  return () => subs.delete(fn);
};

export function usePrefs(): Prefs {
  return useSyncExternalStore(subscribe, getPrefs);
}
