/** User preferences kept in localStorage and shared through a tiny external store. */
import { useSyncExternalStore } from "react";
import { DEFAULT_THEME, THEMES, type ThemeId } from "./theme";

export type WidgetId = "music" | "clock" | "battery" | "ai" | "prompts";

export interface WidgetPref {
  id: WidgetId;
  on: boolean;
}

export interface Prefs {
  theme: ThemeId;
  /** "gradient" or an ASCII creature id. */
  background: string;
  widgets: WidgetPref[];
  readAloud: boolean;
}

export const WIDGET_IDS: WidgetId[] = ["music", "clock", "battery", "ai", "prompts"];

export const DEFAULT_PREFS: Prefs = {
  theme: DEFAULT_THEME,
  background: "axolotl",
  widgets: WIDGET_IDS.map((id) => ({ id, on: true })),
  readAloud: false,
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
  const theme = THEMES.some((t) => t.id === data.theme) ? (data.theme as ThemeId) : DEFAULT_PREFS.theme;
  const background = typeof data.background === "string" && data.background ? data.background : DEFAULT_PREFS.background;
  return { theme, background, widgets: normalizeWidgets(data.widgets), readAloud: data.readAloud === true };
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
