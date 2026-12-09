// Pure helpers for everything around the creature: tap shockwaves, the drag trail, the
// ambient current and light shafts, ordered dithering, contour glyphs and touch reactions.
// Positions are canvas CSS pixels unless noted.

export type Ripple = { x: number; y: number; born: number; strength: number }
export type TrailPoint = { x: number; y: number; born: number }
/** A touch near the creature, in body units relative to its anchor. */
export type Touch = { u: number; v: number; born: number }
export type Stimulus = { u: number; v: number; age: number; excite: number }

export const RIPPLE_SPEED = 240
export const RIPPLE_LIFE = 1.6
const RIPPLE_WIDTH = 20
const RIPPLE_PUSH = 9
export const TRAIL_LIFE = 0.9
export const STIMULUS_LIFE = 4

const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v)

/** Ring brightness (lift) and outward displacement in px at a point. */
export function rippleAt(ripples: readonly Ripple[], x: number, y: number, time: number) {
  let lift = 0
  let dx = 0
  let dy = 0
  for (const r of ripples) {
    const age = time - r.born
    if (age < 0 || age > RIPPLE_LIFE) continue
    const ox = x - r.x
    const oy = y - r.y
    const d = Math.hypot(ox, oy) || 1
    const off = (d - RIPPLE_SPEED * age) / RIPPLE_WIDTH
    if (off > 3 || off < -3) continue
    const fade = (1 - age / RIPPLE_LIFE) ** 2
    const ring = Math.exp(-off * off) * fade * r.strength
    lift += ring
    dx += (ox / d) * ring * RIPPLE_PUSH
    dy += (oy / d) * ring * RIPPLE_PUSH
  }
  return { lift: Math.min(1.5, lift), dx, dy }
}

export const aliveRipples = (ripples: readonly Ripple[], time: number) =>
  ripples.filter((r) => time - r.born <= RIPPLE_LIFE)

export const aliveTrail = (trail: readonly TrailPoint[], time: number) =>
  trail.filter((p) => time - p.born <= TRAIL_LIFE)

/** Trail mote brightness by age, the lab's (1 - age)^1.4 fade. */
export function trailGlow(age: number) {
  return age < 0 || age > TRAIL_LIFE ? 0 : (1 - age / TRAIL_LIFE) ** 1.4
}

const BAYER4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5] as const

/** Ordered-dither threshold in [0, 1) for a cell. */
export function bayer4(col: number, row: number) {
  return BAYER4[(row & 3) * 4 + (col & 3)]! / 16
}

/**
 * Contour glyph for a silhouette cell from its brightness gradient (gx, gy are
 * right-minus-left and down-minus-up). Judged in pixels, since cells are taller than wide.
 */
export function edgeGlyph(gx: number, gy: number, cw: number, ch: number): string | null {
  const ax = Math.abs(gx / cw)
  const ay = Math.abs(gy / ch)
  if (ax + ay < 0.012) return null
  if (ay > 2 * ax) return gy > 0 ? '-' : '_'
  if (ax > 2 * ay) return '|'
  return gx * gy > 0 ? '/' : '\\'
}

/**
 * Ambient light in [0, 1]: slow current streaks plus slanted swaying shafts, fading out
 * toward the bottom of the screen where the UI sits. `kind` says how to draw it.
 */
export function ambient(x: number, y: number, t: number, width: number, height: number) {
  const n =
    Math.sin(x * 0.017 + t * 0.35 + Math.sin(y * 0.011 - t * 0.2) * 1.8) *
    Math.sin(y * 0.021 - t * 0.25 + Math.sin(x * 0.009 + t * 0.15) * 1.5)
  const current = n > 0 ? n * n * n : 0
  let shaft = 0
  for (let k = 0; k < 3; k++) {
    const foot = width * (0.2 + 0.32 * k) + width * 0.06 * Math.sin(0.21 * t + 1.7 * k)
    const lean = foot - 0.3 * y
    const wide = width * (0.08 + 0.025 * Math.sin(0.17 * t + 2.3 * k))
    const o = (x - lean) / wide
    shaft += (0.65 + 0.35 * Math.sin(0.3 * t + 1.1 * k)) * Math.exp(-o * o)
  }
  const depth = clamp(1.2 - (y / height) * 1.4, 0, 1)
  const level = clamp((0.75 * current + 0.42 * shaft) * depth, 0, 1)
  return { level, kind: current > 0.3 * shaft ? 'current' : 'shaft' } as const
}

export function stimulusFrom(touch: Touch | null, time: number): Stimulus | null {
  if (!touch) return null
  const age = time - touch.born
  if (age < 0 || age > STIMULUS_LIFE) return null
  return { u: touch.u, v: touch.v, age, excite: Math.exp(-age * 1.4) }
}

/**
 * Body-unit offset that makes the creature dart away from the touch and drift back:
 * rises within ~0.3 s, then eases home, reaching ~0 by STIMULUS_LIFE.
 */
export function recoil(s: Stimulus | null): [number, number] {
  if (!s) return [0, 0]
  const d = Math.hypot(s.u, s.v)
  const [ux, uy] = d > 1e-3 ? [-s.u / d, -s.v / d] : [0, -1]
  const amount = 0.55 * (1 - Math.exp(-s.age * 8)) * Math.exp(-s.age * 1.3) * (1 - s.age / STIMULUS_LIFE)
  return [ux * amount, uy * amount * 0.6]
}

/** Extra phase that speeds a cycle up after a touch; ends on a whole number of turns so it never jumps. */
export function excitedPhase(s: Stimulus | null, turns: number) {
  return s ? Math.PI * 2 * turns * (1 - Math.exp(-s.age * 1.5)) : 0
}

/** Audio levels clamped to [0, 1]; missing or NaN reads as silence. */
export function readAudio(a: { bass: number; mid: number; high: number } | undefined) {
  const f = (v: number | undefined) => (v !== undefined && v > 0 ? Math.min(1, v) : 0)
  return { bass: f(a?.bass), mid: f(a?.mid), high: f(a?.high) }
}
