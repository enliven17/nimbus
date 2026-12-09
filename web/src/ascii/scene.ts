// Draws everything behind and around the creature through the glyph atlas: the ambient
// current and light shafts, two parallax dust layers, tap shockwave rings and the drag trail.

import type { Atlas } from './atlas'
import type { Layout, RGB } from './engine'
import { ambient, bayer4, rippleAt, trailGlow, type Ripple, type TrailPoint } from './field'

export type Tone = 'dark' | 'light'
export type Mote = { x: number; y: number; vx: number; vy: number; seed: number; glyph: string; level: number; near: boolean }
export type SceneState = {
  layout: Layout
  time: number
  /** Ambient clock; runs faster with the music's mids. */
  flow: number
  bass: number
  high: number
  ripples: readonly Ripple[]
  trail: readonly TrailPoint[]
  /** Parallax shift in px for the nearest layer. */
  parallax: readonly [number, number]
}

const DUST_GLYPHS = ['.', '.', '.', '-', "'", ',', '·'] as const
const AMBIENT_ALPHA: Record<Tone, readonly number[]> = {
  dark: [0.05, 0.09, 0.14, 0.2, 0.27],
  light: [0.035, 0.06, 0.09, 0.12, 0.16],
}
const DUST_ALPHA: Record<Tone, readonly number[]> = {
  dark: [0.14, 0.24, 0.34, 0.44],
  light: [0.1, 0.17, 0.24, 0.3],
}

const rgba = (c: RGB, a: number) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a.toFixed(3)})`

export function makeMotes(width: number, height: number, cw: number, ch: number): Mote[] {
  const cells = (width / cw) * (height / ch)
  const make = (near: boolean): Mote => ({
    x: Math.random() * width,
    y: Math.random() * height,
    vy: near ? 6 + Math.random() * 7 : 2 + Math.random() * 4,
    vx: (Math.random() - 0.5) * (near ? 4 : 2),
    seed: Math.random() * 6.28,
    glyph: near ? '+' : DUST_GLYPHS[(Math.random() * DUST_GLYPHS.length) | 0]!,
    level: (Math.random() * 4) | 0,
    near,
  })
  return [
    ...Array.from({ length: Math.round(cells / 90) }, () => make(false)),
    ...Array.from({ length: Math.round(cells / 300) }, () => make(true)),
  ]
}

export function stepMotes(motes: readonly Mote[], s: SceneState, dt: number): Mote[] {
  const { width, height, ch } = s.layout
  return motes.map((m) => {
    const y = m.y + m.vy * dt
    const x = m.x + (m.vx + Math.sin(s.flow * 0.3 + m.seed) * 2) * dt
    return y > height + ch ? { ...m, y: -ch, x: Math.random() * width } : { ...m, x, y }
  })
}

/** Ambient current, light shafts and shockwave rings over every free cell. */
export function drawAmbient(ctx: CanvasRenderingContext2D, atlas: Atlas, s: SceneState, occupied: Uint8Array, tone: Tone, dust: RGB, ring: RGB) {
  const { width, height, cw, ch } = s.layout
  const cols = Math.ceil(width / cw)
  const rows = Math.ceil(height / ch)
  const alphas = AMBIENT_ALPHA[tone]
  const inks = alphas.map((a) => rgba(dust, a))
  const ringInks = [0.18, 0.3, 0.45].map((a) => rgba(ring, tone === 'light' ? a * 0.8 : a))
  const [px, py] = s.parallax
  const boost = 1 + 0.6 * s.bass
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      if (occupied[row * cols + col]) continue
      const x = col * cw + cw / 2
      const y = row * ch + ch / 2
      const wave = s.ripples.length ? rippleAt(s.ripples, x, y, s.time).lift : 0
      if (wave > 0.2) {
        const glyph = wave > 0.75 ? 'o' : wave > 0.4 ? '+' : '.'
        atlas.draw(ctx, col * cw, row * ch, glyph, ringInks[wave > 0.75 ? 2 : wave > 0.4 ? 1 : 0]!)
        continue
      }
      // Far layer: shifts at 60% of the near parallax.
      const a = ambient(x - px * 0.6, y - py * 0.6, s.flow, width, height)
      const level = a.level * boost
      if (level < 0.14 + bayer4(col, row) * 0.6) continue
      const glyph =
        a.kind === 'shaft' ? ((row * 2 + col) % 3 === 0 ? '/' : '.') : level > 0.6 ? '~' : level > 0.38 ? '-' : '.'
      atlas.draw(ctx, col * cw, row * ch, glyph, inks[Math.min(alphas.length - 1, (level * alphas.length) | 0)]!)
    }
  }
}

/** Far specks and near twinkling motes, each shifted by its own parallax and pushed by shockwaves. */
export function drawMotes(ctx: CanvasRenderingContext2D, atlas: Atlas, s: SceneState, motes: readonly Mote[], tone: Tone, dust: RGB) {
  const { cw, ch } = s.layout
  const inks = DUST_ALPHA[tone].map((a) => rgba(dust, a))
  const [px, py] = s.parallax
  const twinkleAt = 0.7 - 0.5 * s.high
  for (const m of motes) {
    const depth = m.near ? 1 : 0.35
    const wave = s.ripples.length ? rippleAt(s.ripples, m.x, m.y, s.time) : null
    const x = m.x + px * depth + (wave ? wave.dx * 3 : 0)
    const y = m.y + py * depth + (wave ? wave.dy * 3 : 0)
    const glyph = m.near ? (Math.sin(s.flow * (1 + m.level) + m.seed * 40) > twinkleAt ? '*' : '+') : m.glyph
    atlas.draw(ctx, Math.floor(x / cw) * cw, Math.floor(y / ch) * ch, glyph, inks[m.near ? 3 : m.level]!)
  }
}

/** Drag trail: motes that cool from * to + to . and the brightest throw a short ray each side. */
export function drawTrail(ctx: CanvasRenderingContext2D, atlas: Atlas, s: SceneState, tone: Tone, ink: RGB) {
  const { cw, ch } = s.layout
  const scale = tone === 'light' ? 0.75 : 1
  for (const p of s.trail) {
    const glow = trailGlow(s.time - p.born)
    if (glow <= 0.02) continue
    const x = Math.floor(p.x / cw) * cw
    const y = Math.floor(p.y / ch) * ch
    const color = rgba(ink, (0.2 + 0.65 * glow) * scale)
    atlas.draw(ctx, x, y, glow > 0.55 ? '*' : glow > 0.18 ? '+' : '.', color)
    if (glow > 0.6) {
      const ray = rgba(ink, 0.3 * glow * scale)
      atlas.draw(ctx, x - cw, y, '-', ray)
      atlas.draw(ctx, x + cw, y, '-', ray)
    }
  }
}
