/** Colour themes. Each one maps to CSS variables that Tailwind reads as `rgb(var(--x) / <alpha>)`. */

export type ThemeId = "peach" | "lilac" | "mint" | "sand" | "midnight" | "mono";
export type RGB = readonly [number, number, number];

export interface Theme {
  id: ThemeId;
  label: string;
  dark: boolean;
  /** Page background, top to bottom. */
  bg: [string, string, string];
  /** The three soft blobs of the gradient wallpaper. */
  blobs: [string, string, string];
  ink: string;
  inkSoft: string;
  inkFaint: string;
  /** Text drawn on an ink surface (the opposite of ink). */
  paper: string;
  accent: string;
  accentDeep: string;
  accent2: string;
  /** Solid surfaces inside glass (cards, rows). */
  surface: string;
  glass: string;
  glassAlpha: number;
  /** Sheets: on dark themes a tinted base keeps text readable over the wallpaper. */
  glassStrong: string;
  glassBorder: string;
}

const light = { dark: false, paper: "#ffffff", surface: "#ffffff", glass: "#fffcf9", glassAlpha: 0.62, glassStrong: "rgba(255,252,249,0.82)", glassBorder: "rgba(255,255,255,0.7)" };

export const THEMES: Theme[] = [
  { ...light, id: "peach", label: "Peach", bg: ["#f8eee7", "#f4e0d4", "#efd2c2"], blobs: ["#ffb38f", "#ff9fb4", "#c9e7c4"],
    ink: "#1b1714", inkSoft: "#5f5650", inkFaint: "#9a8f87", accent: "#f2774f", accentDeep: "#e0603a", accent2: "#ff4b6e" },
  { ...light, id: "lilac", label: "Lilac", glass: "#fbf9ff", bg: ["#f1ecf7", "#ebe3f5", "#e3d8f1"], blobs: ["#b9a4ff", "#f3a6e3", "#a8d8f0"],
    ink: "#17141f", inkSoft: "#5a5468", inkFaint: "#9a93a8", accent: "#7c5cff", accentDeep: "#6646ec", accent2: "#e36bd0" },
  { ...light, id: "mint", label: "Mint", glass: "#f9fdfb", bg: ["#eaf2ee", "#e2ede7", "#d7e7de"], blobs: ["#9fdcc4", "#d3ebae", "#a9d2e8"],
    ink: "#1f2523", inkSoft: "#55605b", inkFaint: "#8f9a95", accent: "#1fa37a", accentDeep: "#178a66", accent2: "#5cc6a0" },
  { ...light, id: "sand", label: "Sand", glass: "#fdfbf7", bg: ["#f4efe7", "#efe7db", "#e8ddcd"], blobs: ["#f2cf9e", "#b3c1ff", "#ebc0a8"],
    ink: "#1c1a17", inkSoft: "#5e5850", inkFaint: "#9b948a", accent: "#2f5bff", accentDeep: "#1f45e0", accent2: "#7a93ff" },
  { id: "midnight", label: "Midnight", dark: true, bg: ["#0d0f1a", "#141428", "#1a1730"], blobs: ["#2c3c9c", "#5a3496", "#1d5470"],
    ink: "#f2f1f7", inkSoft: "#b3b1c4", inkFaint: "#7c7a92", paper: "#0d0f1a", accent: "#6c8cff", accentDeep: "#5674f0", accent2: "#b57bff",
    surface: "#262441", glass: "#ffffff", glassAlpha: 0.08, glassStrong: "rgba(26,24,48,0.86)", glassBorder: "rgba(255,255,255,0.12)" },
  { ...light, id: "mono", label: "Mono", glass: "#ffffff", bg: ["#f8f8f8", "#f1f1f1", "#e9e9e9"], blobs: ["#dedede", "#d2d2d2", "#e8e8e8"],
    ink: "#111111", inkSoft: "#555555", inkFaint: "#999999", accent: "#111111", accentDeep: "#000000", accent2: "#5a5a5a" },
];

export const DEFAULT_THEME: ThemeId = "peach";

export function resolveTheme(id: string | null | undefined): Theme {
  return THEMES.find((t) => t.id === id) ?? THEMES[0];
}

export function hexToRgb(hex: string): RGB {
  const h = hex.replace("#", "");
  const full = h.length === 3 ? h.replace(/./g, (c) => c + c) : h;
  const n = parseInt(full, 16);
  return Number.isNaN(n) || full.length !== 6 ? [0, 0, 0] : [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

const channels = (hex: string) => hexToRgb(hex).join(" ");

/** The CSS variables a theme sets on <html>. */
export function themeVars(t: Theme): Record<string, string> {
  return {
    "--ink": channels(t.ink),
    "--ink-soft": channels(t.inkSoft),
    "--ink-faint": channels(t.inkFaint),
    "--paper": channels(t.paper),
    "--accent": channels(t.accent),
    "--accent-deep": channels(t.accentDeep),
    "--accent-2": channels(t.accent2),
    "--surface": channels(t.surface),
    "--glass": channels(t.glass),
    "--glass-a": String(t.glassAlpha),
    "--glass-strong-bg": t.glassStrong,
    "--glass-border": t.glassBorder,
    "--bg-1": t.bg[0],
    "--bg-2": t.bg[1],
    "--bg-3": t.bg[2],
    "--blob-1": t.blobs[0],
    "--blob-2": t.blobs[1],
    "--blob-3": t.blobs[2],
  };
}

/** Two-stop palette for the ASCII background, taken from the accent gradient. */
export function accentPalette(t: Theme): { a: RGB; b: RGB } {
  return { a: hexToRgb(t.accent), b: hexToRgb(t.accent2) };
}

export function applyTheme(t: Theme, root: HTMLElement = document.documentElement) {
  Object.entries(themeVars(t)).forEach(([k, v]) => root.style.setProperty(k, v));
  root.style.colorScheme = t.dark ? "dark" : "light";
  root.classList.toggle("dark", t.dark);
}
