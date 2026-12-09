import { bayer4, edgeGlyph, recoil, rippleAt, type Ripple, type Stimulus } from './field'

// Procedural ASCII field: a creature's light field is sampled once per glyph cell, then
// mapped to a glyph ramp on translucent tinted tiles. Pure functions only; the React
// component owns drawing and the frame loop.

export type RGB = readonly [number, number, number]
/** Light at one point: k = brightness, w = white core, m = hue mix from palette a to b. */
export type Sample = { k: number; w: number; m: number }
export type Palette = { a: RGB; b: RGB }

export interface Creature {
  id: string
  label: string
  /** Body-unit bounding box relative to the anchor; limits which cells are sampled. */
  bounds: { top: number; bottom: number; left: number; right: number }
  /**
   * Per-frame pose, computed once and handed to every sample() call of that frame.
   * `stimulus` is a recent touch near the creature, for a fitting reaction.
   */
  prepare(time: number, stimulus?: Stimulus): unknown
  sample(u: number, v: number, pose: unknown, time: number): Sample
}

export type Cell = { x: number; y: number; glyph: string; tile?: string; color: string }
export type Layout = {
  width: number
  height: number
  cw: number
  ch: number
  /** Creature anchor as a fraction of the canvas. */
  anchorX: number
  anchorY: number
  /** Pixels per body unit. */
  scale: number
}

export const RAMP = [
  ['.', ','],
  ["'", '`'],
  [':', "'"],
  [';', ':'],
  ['o', ';'],
  ['t', 'o'],
  ['%', 't'],
  ['S', '%'],
  ['X', 'S'],
  ['8', 'X'],
  ['@', '8'],
  ['#', '@'],
] as const

export const EDGE_GLYPHS = ['-', '_', '|', '/', '\\'] as const

const ACCENTS_DARK = ['#f9a8d4', '#fcd34d', '#86efac', '#c4b5fd'] as const
const ACCENTS_LIGHT = ['#db2777', '#d97706', '#16a34a', '#7c3aed'] as const

const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v)
const lerp = (a: number, b: number, t: number) => a + (b - a) * t
const mixRGB = (x: RGB, y: RGB, t: number): RGB => [
  lerp(x[0], y[0], t),
  lerp(x[1], y[1], t),
  lerp(x[2], y[2], t),
]

export function hash(x: number, y: number, t: number) {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(t, 1103515245)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  h ^= h >>> 16
  return (h >>> 0) / 4294967296
}

/** Gentle back-and-forth drift between two palettes over `period` seconds. */
export function driftPalette(from: Palette, to: Palette, time: number, period = 24): Palette {
  const raw = 0.5 - 0.5 * Math.cos((time / period) * Math.PI * 2)
  // Quantised so the style cache and glyph atlas only ever see 19 palettes.
  const t = Math.round(raw * 18) / 18
  return { a: mixRGB(from.a, to.a, t), b: mixRGB(from.b, to.b, t) }
}

type Style = { tile: string; glyph: string }
export type Styler = {
  style(palette: Palette, tb: number, lv: number, wb: number): Style
  accents: readonly string[]
}

const rgba = (c: readonly number[], a: number) =>
  `rgba(${c.map((v) => clamp(v | 0, 0, 255)).join(',')},${a.toFixed(3)})`

/** Pushes channels away from their mean so tints survive on a pale wallpaper. */
function saturate(c: readonly number[], amount: number) {
  const mean = (c[0]! + c[1]! + c[2]!) / 3
  return c.map((v) => mean + (v - mean) * amount)
}

function darkStyle(base: number[], L: number, w: number, hot: boolean): Style {
  // Hottest cells invert: pale tile, near-black glyph.
  const tile = base.map((v) => lerp(v * 0.58, 236, hot ? 0.5 + w * 0.3 : 0))
  const glyph = hot ? [6, 10, 16] : base.map((v) => lerp(v, 246, clamp(0.12 + L * 0.5 + w * 0.34, 0, 0.94)))
  return {
    tile: rgba(tile, hot ? 0.9 : 0.1 + L * 0.5),
    glyph: rgba(glyph, hot ? 1 : 0.4 + L * 0.6),
  }
}

function lightStyle(base: number[], L: number, w: number, hot: boolean): Style {
  // On light walls "bright" means dense and dark: glyphs deepen with level, cores invert to white.
  const deep = saturate(base, 1.35).map((v) => v * 0.62)
  if (hot) return { tile: rgba(deep.map((v) => v * 0.72), 0.78), glyph: rgba([250, 250, 247], 1) }
  return {
    tile: rgba(deep, 0.05 + L * 0.2),
    glyph: rgba(deep.map((v) => v * lerp(0.95, 0.4, clamp(L * 0.6 + w, 0, 1))), 0.4 + L * 0.5),
  }
}

export function createStyler(dark = true): Styler {
  const cache = new Map<number, Style>()
  let current = ''
  const style = (palette: Palette, tb: number, lv: number, wb: number): Style => {
    const id = `${palette.a.join()}|${palette.b.join()}`
    if (id !== current) {
      cache.clear()
      current = id
    }
    const key = (tb * 12 + lv) * 3 + wb
    const hit = cache.get(key)
    if (hit) return hit
    const base = [0, 1, 2].map((i) => lerp(palette.a[i]!, palette.b[i]!, tb / 5))
    const L = (lv + 0.5) / 12
    const w = [0, 0.3, 0.62][wb]!
    const hot = lv >= 10 && wb > 0
    const made = (dark ? darkStyle : lightStyle)(base, L, w, hot)
    cache.set(key, made)
    return made
  }
  return { style, accents: dark ? ACCENTS_DARK : ACCENTS_LIGHT }
}

const TICK_RATE = 1.4
const MIN_LIGHT = 0.055

export type FrameFx = {
  /** Audio bass 0..1: the creature swells and brightens. */
  bass?: number
  /** Audio highs 0..1: more accent sparkles. */
  high?: number
  /** Tap shockwaves (canvas px) that warp and light the creature as they pass. */
  ripples?: readonly Ripple[]
  /** Recent touch near the creature: it darts away, then drifts back. */
  stimulus?: Stimulus | null
}

type Grid = { r0: number; c0: number; rows: number; cols: number; light: Float32Array; white: Float32Array; mix: Float32Array }

function sampleGrid(layout: Layout, time: number, creature: Creature, fx: FrameFx, scale: number): Grid {
  const { width, height, cw, ch } = layout
  const bass = fx.bass ?? 0
  const stimulus = fx.stimulus ?? undefined
  const [du, dv] = recoil(stimulus ?? null)
  const pose = creature.prepare(time, stimulus)
  const cx = width * layout.anchorX + du * scale
  const cy = height * layout.anchorY + dv * scale
  const { top, bottom, left, right } = creature.bounds
  // One spare cell on each side so contour detection sees the empty neighbours.
  const r0 = Math.max(0, Math.floor((cy + top * scale) / ch) - 1)
  const r1 = Math.min(Math.ceil(height / ch), Math.ceil((cy + bottom * scale) / ch) + 1)
  const c0 = Math.max(0, Math.floor((cx + left * scale) / cw) - 1)
  const c1 = Math.min(Math.ceil(width / cw), Math.ceil((cx + right * scale) / cw) + 1)
  const rows = Math.max(0, r1 - r0)
  const cols = Math.max(0, c1 - c0)
  const light = new Float32Array(rows * cols)
  const white = new Float32Array(rows * cols)
  const mix = new Float32Array(rows * cols)
  const ripples = fx.ripples && fx.ripples.length ? fx.ripples : null
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      let px = (c0 + c) * cw + cw / 2
      let py = (r0 + r) * ch + ch / 2
      const wave = ripples ? rippleAt(ripples, px, py, time) : null
      if (wave) {
        px -= wave.dx
        py -= wave.dy
      }
      const s = creature.sample((px - cx) / scale, (py - cy) / scale, pose, time)
      let L = Math.min(1, (s.k + s.w * 0.55) * (1 + 0.25 * bass))
      if (wave && L >= MIN_LIGHT) L = Math.min(1, L + wave.lift * 0.25)
      const i = r * cols + c
      light[i] = L >= 0 ? L : 0
      white[i] = s.w
      mix[i] = s.m
    }
  }
  return { r0, c0, rows, cols, light, white, mix }
}

/** Lit cells of one frame. `styler` comes from createStyler and is reused across frames. */
export function frame(
  layout: Layout,
  time: number,
  creature: Creature,
  palette: Palette,
  styler: Styler,
  fx: FrameFx = {},
): Cell[] {
  const { cw, ch } = layout
  const scale = layout.scale * (1 + 0.06 * (fx.bass ?? 0))
  const g = sampleGrid(layout, time, creature, fx, scale)
  const at = (r: number, c: number) => (r < 0 || c < 0 || r >= g.rows || c >= g.cols ? 0 : g.light[r * g.cols + c]!)
  const sparkle = 0.986 - 0.05 * (fx.high ?? 0)
  const cells: Cell[] = []
  for (let r = 0; r < g.rows; r++) {
    for (let c = 0; c < g.cols; c++) {
      const i = r * g.cols + c
      const L = g.light[i]!
      if (!(L >= MIN_LIGHT)) continue
      const row = g.r0 + r
      const col = g.c0 + c
      const w = g.white[i]!
      // Ordered dither between neighbouring levels smooths banding in soft gradients.
      const lv = clamp(Math.floor(L * 12 + (bayer4(col, row) - 0.5) * 0.9), 0, 11)
      const tb = Math.round(clamp(g.mix[i]!, 0, 1) * 5)
      const wb = w < 0.12 ? 0 : w < 0.32 ? 1 : 2
      const hot = lv >= 10 && wb > 0
      const open =
        at(r - 1, c) < MIN_LIGHT || at(r + 1, c) < MIN_LIGHT || at(r, c - 1) < MIN_LIGHT || at(r, c + 1) < MIN_LIGHT
      const edge = !hot && lv >= 2 && open ? edgeGlyph(at(r, c + 1) - at(r, c - 1), at(r + 1, c) - at(r - 1, c), cw, ch) : null
      // Rims read one step brighter, like the lab's tinted outline ink.
      const style = styler.style(palette, tb, edge ? Math.min(9, lv + 2) : lv, wb)
      const tick = Math.floor(time * TICK_RATE + ((col * 7 + row * 13) & 15) / 16)
      const h = hash(col, row, tick)
      cells.push({
        x: col * cw,
        y: row * ch,
        tile: lv >= 1 && !edge ? style.tile : undefined,
        glyph: edge ?? RAMP[lv]![h < 0.55 ? 0 : 1],
        color: lv >= 4 && lv < 10 && h > sparkle ? styler.accents[((h * 1e4) | 0) & 3]! : style.glyph,
      })
    }
  }
  return cells
}
