/** Colour themes. Each one maps to CSS variables that Tailwind reads as `rgb(var(--x) / <alpha>)`. */

export type ThemeId =
  | "peach" | "lilac" | "mint" | "sand" | "ocean" | "rose" | "forest" | "sunset" | "paper" | "mono"
  | "midnight" | "graphite" | "aurora" | "black" | "navy" | "pine" | "plum" | "mocha" | "lagoon" | "album";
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
  /** Solid surfaces (cards, rows). */
  surface: string;
}

type Light = Omit<Theme, "id" | "label" | "bg" | "blobs" | "accent" | "accentDeep" | "accent2">;
const warmInk: Light = { dark: false, paper: "#ffffff", surface: "#ffffff", ink: "#1b1714", inkSoft: "#5f5650", inkFaint: "#9a8f87" };
const coolInk: Light = { ...warmInk, ink: "#141a22", inkSoft: "#525c69", inkFaint: "#8e98a5" };
const darkInk = { dark: true, ink: "#f2f1f7", inkSoft: "#b3b1c4", inkFaint: "#7c7a92" };

export const THEMES: Theme[] = [
  { ...warmInk, id: "peach", label: "Peach", bg: ["#f8eee7", "#f4e0d4", "#efd2c2"], blobs: ["#ffb38f", "#ff9fb4", "#c9e7c4"],
    accent: "#f2774f", accentDeep: "#e0603a", accent2: "#ff4b6e" },
  { ...warmInk, id: "lilac", label: "Lilac", bg: ["#f1ecf7", "#ebe3f5", "#e3d8f1"], blobs: ["#b9a4ff", "#f3a6e3", "#a8d8f0"],
    ink: "#17141f", inkSoft: "#5a5468", inkFaint: "#9a93a8", accent: "#7c5cff", accentDeep: "#6646ec", accent2: "#e36bd0" },
  { ...warmInk, id: "mint", label: "Mint", bg: ["#eaf2ee", "#e2ede7", "#d7e7de"], blobs: ["#9fdcc4", "#d3ebae", "#a9d2e8"],
    ink: "#1f2523", inkSoft: "#55605b", inkFaint: "#8f9a95", accent: "#1fa37a", accentDeep: "#178a66", accent2: "#5cc6a0" },
  { ...warmInk, id: "sand", label: "Sand", bg: ["#f4efe7", "#efe7db", "#e8ddcd"], blobs: ["#f2cf9e", "#b3c1ff", "#ebc0a8"],
    ink: "#1c1a17", inkSoft: "#5e5850", inkFaint: "#9b948a", accent: "#2f5bff", accentDeep: "#1f45e0", accent2: "#7a93ff" },
  { ...coolInk, id: "ocean", label: "Ocean", bg: ["#e9f3f7", "#ddedf3", "#cfe5ee"], blobs: ["#7fc8e6", "#9fb5ff", "#8fe0d0"],
    accent: "#0e86b8", accentDeep: "#0a6c96", accent2: "#3f6ff0" },
  { ...warmInk, id: "rose", label: "Rose", bg: ["#faeef1", "#f6e2e8", "#f1d4dd"], blobs: ["#ffa3bd", "#ffc9a8", "#d8b8ff"],
    ink: "#21161a", inkSoft: "#6a5359", inkFaint: "#a58f95", accent: "#e0457b", accentDeep: "#c42f63", accent2: "#ff8a6b" },
  { ...warmInk, id: "forest", label: "Forest", bg: ["#ecf0e8", "#e1e8db", "#d4dfcc"], blobs: ["#9cc48a", "#d8d48f", "#8fbfae"],
    ink: "#18201a", inkSoft: "#536056", inkFaint: "#8c988f", accent: "#3f7d3a", accentDeep: "#2f6530", accent2: "#a0a63a" },
  { ...warmInk, id: "sunset", label: "Sunset", bg: ["#fbefe4", "#f9e2d1", "#f5d2bd"], blobs: ["#ffb36b", "#ff7d8a", "#b98cff"],
    accent: "#f0642f", accentDeep: "#d24d1c", accent2: "#d9478f" },
  { ...warmInk, id: "paper", label: "Paper", bg: ["#fbfaf6", "#f6f4ee", "#efece4"], blobs: ["#e8e1d0", "#ded8ca", "#ece6da"],
    ink: "#22201c", inkSoft: "#66625a", inkFaint: "#a29d93", accent: "#b5562f", accentDeep: "#984422", accent2: "#7a6a52" },
  { ...warmInk, id: "mono", label: "Mono", bg: ["#f8f8f8", "#f1f1f1", "#e9e9e9"], blobs: ["#dedede", "#d2d2d2", "#e8e8e8"],
    ink: "#111111", inkSoft: "#555555", inkFaint: "#999999", accent: "#111111", accentDeep: "#000000", accent2: "#5a5a5a" },
  { ...darkInk, id: "midnight", label: "Midnight", bg: ["#0d0f1a", "#141428", "#1a1730"], blobs: ["#2c3c9c", "#5a3496", "#1d5470"],
    paper: "#0d0f1a", surface: "#262441", accent: "#6c8cff", accentDeep: "#8aa3ff", accent2: "#b57bff" },
  { ...darkInk, id: "graphite", label: "Graphite", bg: ["#121314", "#18191b", "#1e2023"], blobs: ["#3a3d42", "#2e3238", "#45403a"],
    ink: "#efefef", inkSoft: "#b0b0b0", inkFaint: "#7a7a7a", paper: "#121314", surface: "#26282b", accent: "#d9d9d9", accentDeep: "#f0f0f0", accent2: "#8e9196" },
  { ...darkInk, id: "aurora", label: "Aurora", bg: ["#071417", "#0b1d22", "#10242b"], blobs: ["#1d8f7a", "#4a3ca8", "#1a6c9a"],
    paper: "#071417", surface: "#17323a", accent: "#3fe0b0", accentDeep: "#7af0cc", accent2: "#8a7bff" },
  // soft ink stays at 7:1 or better on these backgrounds, faint at about 3.5:1
  { ...darkInk, id: "black", label: "Black", bg: ["#000000", "#000000", "#050505"], blobs: ["#1c1c1c", "#141414", "#201a26"],
    ink: "#f5f5f5", inkSoft: "#a8a8a8", inkFaint: "#6e6e6e", paper: "#000000", surface: "#161616", accent: "#ff6b4a", accentDeep: "#ff8f75", accent2: "#c77dff" },
  { ...darkInk, id: "navy", label: "Navy", bg: ["#0a1224", "#0e1830", "#122040"], blobs: ["#1e3f8a", "#24507a", "#3a2f7a"],
    ink: "#eef2fb", inkSoft: "#a9b4cc", inkFaint: "#6f7c98", paper: "#0a1224", surface: "#1b2a4a", accent: "#5b9dff", accentDeep: "#8bbaff", accent2: "#56d4e0" },
  { ...darkInk, id: "pine", label: "Pine", bg: ["#0b140f", "#0f1b14", "#13231a"], blobs: ["#1f5a3a", "#3d5a22", "#1a4a4a"],
    ink: "#eef4ef", inkSoft: "#a7b8ac", inkFaint: "#6c7e71", paper: "#0b140f", surface: "#1b2e22", accent: "#5fc77e", accentDeep: "#8adca0", accent2: "#c9c45a" },
  { ...darkInk, id: "plum", label: "Plum", bg: ["#150c18", "#1c1020", "#24142a"], blobs: ["#5a2470", "#7a2a55", "#33307a"],
    ink: "#f6eef8", inkSoft: "#bfaac6", inkFaint: "#85708c", paper: "#150c18", surface: "#2e1d36", accent: "#d77bff", accentDeep: "#e6a6ff", accent2: "#ff7aa8" },
  { ...darkInk, id: "mocha", label: "Mocha", bg: ["#16100c", "#1d1510", "#251b14"], blobs: ["#6a4128", "#5a3a2a", "#7a5a2a"],
    ink: "#f6efe9", inkSoft: "#c2b2a5", inkFaint: "#87776a", paper: "#16100c", surface: "#2f241c", accent: "#e0a06a", accentDeep: "#f0bf92", accent2: "#d9765a" },
  { ...darkInk, id: "lagoon", label: "Lagoon", bg: ["#061416", "#081c1f", "#0b2428"], blobs: ["#11706f", "#1a5a7a", "#0f4a5a"],
    ink: "#eaf7f7", inkSoft: "#a2c0c1", inkFaint: "#678788", paper: "#061416", surface: "#15343a", accent: "#2fd0c8", accentDeep: "#72e4de", accent2: "#5aa8ff" },
];

export const DEFAULT_THEME: ThemeId = "peach";

/** Pickable themes, with the album one listed last. */
export const THEME_CHOICES: { id: ThemeId; label: string }[] = [...THEMES.map(({ id, label }) => ({ id, label })), { id: "album", label: "Album" }];

export function resolveTheme(id: string | null | undefined): Theme {
  return THEMES.find((t) => t.id === id) ?? THEMES[0];
}

export function hexToRgb(hex: string): RGB {
  const h = hex.replace("#", "");
  const full = h.length === 3 ? h.replace(/./g, (c) => c + c) : h;
  const n = parseInt(full, 16);
  return Number.isNaN(n) || full.length !== 6 ? [0, 0, 0] : [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

const toHex = (rgb: readonly number[]) => "#" + rgb.map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, "0")).join("");

/** Linear mix of two hex colours: t = 0 gives a, 1 gives b. */
export function mixHex(a: string, b: string, t: number): string {
  const x = hexToRgb(a);
  const y = hexToRgb(b);
  return toHex(x.map((v, i) => v + (y[i] - v) * t));
}

const luminance = (hex: string) => {
  const [r, g, b] = hexToRgb(hex);
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
};

/** Peach recoloured from the two cover colours; bright covers get a darker accent so text stays readable. */
export function albumTheme(colors: readonly string[] | null | undefined): Theme {
  const base = { ...THEMES[0], id: "album" as const, label: "Album" };
  if (!colors || colors.length < 2 || !/^#[0-9a-f]{6}$/i.test(colors[0]) || !/^#[0-9a-f]{6}$/i.test(colors[1])) return base;
  const [a, b] = colors;
  const accent = luminance(a) > 0.62 ? mixHex(a, "#000000", 0.35) : a;
  return {
    ...base,
    accent,
    accentDeep: mixHex(accent, "#000000", 0.2),
    accent2: b,
    bg: [mixHex(a, "#ffffff", 0.92), mixHex(a, "#ffffff", 0.86), mixHex(b, "#ffffff", 0.82)],
    blobs: [mixHex(a, "#ffffff", 0.35), mixHex(b, "#ffffff", 0.35), mixHex(a, b, 0.5)],
  };
}

const COLOR_KEYS = ["ink", "inkSoft", "inkFaint", "paper", "accent", "accentDeep", "accent2", "surface"] as const;

/** A theme part way from a to b, for smooth changes (the album theme follows each track). */
export function mixTheme(a: Theme, b: Theme, t: number): Theme {
  const mixed = { ...b, dark: t < 0.5 ? a.dark : b.dark } as Theme;
  COLOR_KEYS.forEach((k) => (mixed[k] = mixHex(a[k], b[k], t)));
  mixed.bg = b.bg.map((c, i) => mixHex(a.bg[i], c, t)) as Theme["bg"];
  mixed.blobs = b.blobs.map((c, i) => mixHex(a.blobs[i], c, t)) as Theme["blobs"];
  return mixed;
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

/** Peach keeps the orb's hand-tuned colours exactly. */
const PEACH_ORB: RGB[] = [[255, 179, 138], [255, 92, 133], [255, 38, 84], [189, 71, 224], [235, 189, 245]];

/** The orb's five marble colours (0..1 RGB): light accent, accent, deep, second accent, pale second accent. */
export function orbColors(t: Theme): [number, number, number][] {
  const rgb: RGB[] = t.id === "peach"
    ? PEACH_ORB
    : [mixHex(t.accent, "#ffffff", 0.45), t.accent, t.accentDeep, t.accent2, mixHex(t.accent2, "#ffffff", 0.7)].map(hexToRgb);
  return rgb.map(([r, g, b]) => [r / 255, g / 255, b / 255]);
}

export function applyTheme(t: Theme, root: HTMLElement = document.documentElement) {
  Object.entries(themeVars(t)).forEach(([k, v]) => root.style.setProperty(k, v));
  root.style.colorScheme = t.dark ? "dark" : "light";
  root.classList.toggle("dark", t.dark);
}
