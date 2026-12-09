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
  /** Per-frame pose, computed once and handed to every sample() call of that frame. */
  prepare(time: number): unknown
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

/** Lit cells of one frame. `styler` comes from createStyler and is reused across frames. */
export function frame(
  layout: Layout,
  time: number,
  creature: Creature,
  palette: Palette,
  styler: Styler,
): Cell[] {
  const { width, height, cw, ch, scale } = layout
  const pose = creature.prepare(time)
  const cx = width * layout.anchorX
  const cy = height * layout.anchorY
  const { top, bottom, left, right } = creature.bounds
  const r0 = Math.max(0, Math.floor((cy + top * scale) / ch))
  const r1 = Math.min(Math.ceil(height / ch), Math.ceil((cy + bottom * scale) / ch))
  const c0 = Math.max(0, Math.floor((cx + left * scale) / cw))
  const c1 = Math.min(Math.ceil(width / cw), Math.ceil((cx + right * scale) / cw))
  const cells: Cell[] = []
  for (let row = r0; row < r1; row++) {
    for (let col = c0; col < c1; col++) {
      const s = creature.sample((col * cw + cw / 2 - cx) / scale, (row * ch + ch / 2 - cy) / scale, pose, time)
      const L = Math.min(1, s.k + s.w * 0.55)
      if (!(L >= 0.055)) continue
      const tb = Math.round(clamp(s.m, 0, 1) * 5)
      const lv = Math.min(11, (L * 12) | 0)
      const wb = s.w < 0.12 ? 0 : s.w < 0.32 ? 1 : 2
      const style = styler.style(palette, tb, lv, wb)
      // Each cell re-rolls its glyph variant on its own staggered clock, so the field shimmers.
      const tick = Math.floor(time * TICK_RATE + ((col * 7 + row * 13) & 15) / 16)
      const h = hash(col, row, tick)
      cells.push({
        x: col * cw,
        y: row * ch,
        tile: lv >= 1 ? style.tile : undefined,
        glyph: RAMP[lv]![h < 0.55 ? 0 : 1],
        color: lv >= 4 && lv < 10 && h > 0.986 ? styler.accents[((h * 1e4) | 0) & 3]! : style.glyph,
      })
    }
  }
  return cells
}
