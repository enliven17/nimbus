import type { Creature, Sample } from '../engine'
import type { Stimulus } from '../field'
import { clamp, ellipse, shade } from '../sdf'

// Moon jelly: a scalloped bell that pulses, four glowing gonads, frilly oral arms and
// thin tentacles whose waves travel down and trail behind the slow drift.

const TENTACLES = [
  { x: -0.86, len: 2.0, phase: 0.0 },
  { x: -0.58, len: 2.35, phase: 1.7 },
  { x: -0.3, len: 1.9, phase: 3.1 },
  { x: 0.02, len: 2.45, phase: 4.4 },
  { x: 0.3, len: 2.05, phase: 5.9 },
  { x: 0.58, len: 2.3, phase: 0.9 },
  { x: 0.86, len: 1.95, phase: 2.6 },
] as const
const ARMS = [
  { x: -0.13, phase: 0 },
  { x: 0.13, phase: 2.2 },
] as const
const GONADS = [
  [-0.42, -0.14],
  [-0.15, -0.3],
  [0.15, -0.3],
  [0.42, -0.14],
] as const
const ARM_LEN = 1.3

function prepare(time: number, touch?: Stimulus) {
  // A touch makes it clench hard and jet away (the engine moves it).
  const jet = touch ? Math.sin(Math.min(1, touch.age / 0.6) * Math.PI) : 0
  const beat = Math.max(0.5 + 0.5 * Math.sin(time * 1.7), jet)
  const squeeze = beat * beat
  const x = Math.sin(time * 0.31) * 0.25
  const y = Math.sin(time * 1.7 - 1.2) * 0.08 + Math.sin(time * 0.23) * 0.1
  return {
    x,
    bellY: y - 0.55,
    rx: 0.95 - 0.16 * squeeze,
    ry: 0.72 + 0.1 * squeeze,
    // Tentacles lag the drift, so they lean against the direction of travel.
    lean: -Math.cos(time * 0.31) * 0.3,
  }
}

type Pose = ReturnType<typeof prepare>

function bell(lu: number, lv: number, p: Pose, time: number): Sample | null {
  const edge = 0.12 + 0.035 * Math.sin(lu * 16 + time)
  const dome = ellipse(lu, lv, 0, 0, p.rx, p.ry)
  const d = Math.max(dome, lv - edge)
  if (d > 0.25) return null
  const m = clamp(0.3 + lv * 0.25 + 0.1 * Math.sin(time + lu * 3), 0, 1)
  if (d >= 0) return { ...shade(d), m }
  const ribs = 0.85 + 0.15 * Math.cos(Math.atan2(lv + 0.4, lu) * 14)
  let { k, w } = shade(d)
  k *= ribs
  if (ellipse(lu, lv, 0, 0.12, p.rx * 0.8, p.ry * 0.6) < 0) k *= 0.62
  const g = p.rx / 0.95
  for (const [gx, gy] of GONADS) {
    if (Math.hypot(lu - gx * g, lv - gy) < 0.11 * g) return { k: 0.75, w: 0.45, m: m + 0.2 }
  }
  if (lv - edge > -0.06) return { k: 0.8, w: 0.35, m }
  return { k, w, m }
}

const brighter = (a: Sample | null, b: Sample) => (a && a.k >= b.k ? a : b)

/** Distance from a cell to a mostly vertical wavy strand, using its local slope. */
function strand(u: number, s: number, at: (s: number) => number, len: number) {
  const x = at(s)
  const slope = (at(s + 0.01) - x) / (0.01 * len)
  return Math.abs(u - x) / Math.sqrt(1 + slope * slope)
}

function tentacles(u: number, v: number, p: Pose, time: number): Sample | null {
  const top = p.bellY + 0.1
  if (v < top) return null
  let best: Sample | null = null
  for (const a of ARMS) {
    const s = (v - top) / ARM_LEN
    if (s > 1) continue
    const at = (q: number) =>
      p.x + a.x * (1 - 0.4 * q) + p.lean * 0.5 * q * q + 0.1 * q * Math.sin(q * 4 - time * 1.8 + a.phase)
    const r = 0.1 * (1 - s * 0.6) * (0.75 + 0.25 * Math.sin(s * 18 - time * 2.5 + a.phase))
    const d = strand(u, s, at, ARM_LEN) - r
    best = brighter(best, d < 0 ? { k: 0.62 - 0.15 * s, w: 0.1, m: 0.55 + 0.3 * s } : { k: 0.28 * Math.exp(-d * 25), w: 0, m: 0.6 })
  }
  for (const t of TENTACLES) {
    const s = (v - top) / t.len
    if (s > 1) continue
    const at = (q: number) =>
      p.x + t.x * p.rx * (1 - 0.3 * q) + p.lean * q * q + 0.16 * q * Math.sin(q * 5 - time * 2.1 + t.phase)
    const r = 0.05 * (1 - s) + 0.015
    const d = strand(u, s, at, t.len) - r
    const fade = 1 - 0.55 * s
    best = brighter(
      best,
      d < 0
        ? { k: (0.55 + 0.1 * Math.sin(s * 40 - time * 3)) * fade, w: 0.08 * (1 - s), m: 0.5 + 0.5 * s }
        : { k: 0.26 * fade * Math.exp(-d * 25), w: 0, m: 0.5 + 0.5 * s },
    )
  }
  return best
}

const DARK: Sample = { k: 0, w: 0, m: 0 }

function sample(u: number, v: number, p: Pose, time: number): Sample {
  const b = bell(u - p.x, v - p.bellY, p, time)
  if (b && b.k > 0.3) return b
  const t = tentacles(u, v, p, time)
  if (!b) return t ?? DARK
  return t && t.k > b.k ? t : b
}

export const jellyfish: Creature = {
  id: 'jellyfish',
  label: 'Jellyfish',
  bounds: { top: -1.6, bottom: 2.3, left: -1.6, right: 1.6 },
  prepare,
  sample: sample as Creature['sample'],
}
