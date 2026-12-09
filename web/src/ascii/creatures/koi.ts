import type { Creature, Sample } from '../engine'
import { excitedPhase, type Stimulus } from '../field'
import { clamp, ellipse, rotate, shade } from '../sdf'

// Koi seen from above, swimming a slow figure eight. A travelling wave bends the spine,
// the forked tail and pectoral fins flap, ripples spread from where it has been, and it
// slides under two lily pads.

const S = 1.3
const A = 1.15
const B = 0.5
const SPEED = 0.2
const WAG = 3.2
const RIPPLE_PERIOD = 5
const RIPPLES = 3
const PADS = [
  [-1.75, -1.1, 0.34, 0.5],
  [1.8, 1.05, 0.3, 3.6],
] as const

function path(time: number) {
  const a = time * SPEED
  const heading = Math.atan2(2 * B * Math.cos(2 * a), A * Math.cos(a))
  return { x: A * Math.sin(a), y: B * Math.sin(2 * a), heading }
}

function prepare(time: number, touch?: Stimulus) {
  const now = path(time)
  const ripples = Array.from({ length: RIPPLES }, (_, j) => {
    const offset = (j * RIPPLE_PERIOD) / RIPPLES
    const born = Math.floor((time - offset) / RIPPLE_PERIOD) * RIPPLE_PERIOD + offset
    const at = path(born)
    // Rings start at the tail, a body length behind the head.
    return {
      x: at.x - Math.cos(at.heading) * 0.8,
      y: at.y - Math.sin(at.heading) * 0.8,
      age: (time - born) / RIPPLE_PERIOD,
    }
  })
  return {
    x: now.x,
    y: now.y,
    cos: Math.cos(now.heading),
    sin: Math.sin(now.heading),
    // Startled: the tail beats faster and the fins flare.
    wag: time * WAG + excitedPhase(touch ?? null, 3),
    fin: 0.75 + 0.35 * Math.sin(time * 2.4) + 0.4 * (touch?.excite ?? 0),
    ripples,
  }
}

type Pose = ReturnType<typeof prepare>

/** Lateral spine offset: nothing at the head, growing toward the tail. */
const spine = (lx: number, wag: number) => 0.13 * ((0.65 - lx) / 1.6) ** 2 * Math.sin(lx * 3.5 + wag)

function fins(lx: number, ly: number, fin: number) {
  let d = 1
  for (const side of [-1, 1]) {
    const [px, py] = rotate(lx, ly, 0.2, side * 0.26, -side * fin)
    d = Math.min(d, ellipse(px, py, 0.08, side * 0.3, 0.19, 0.075))
    d = Math.min(d, ellipse(lx, ly, -0.3, side * 0.2, 0.12, 0.05))
  }
  return d
}

function tail(lx: number, y: number) {
  if (lx > -0.6 || lx < -1.28) return 1
  const s = (-0.6 - lx) / 0.68
  const half = 0.05 + 0.33 * s
  const notch = s > 0.55 ? (s - 0.55) * 0.55 : -1
  return Math.max(Math.abs(y) - half, notch - Math.abs(y))
}

function fish(u: number, v: number, p: Pose, time: number): Sample | null {
  const px = u - p.x
  const py = v - p.y
  if (px * px + py * py > 2.2) return null
  const lx = px * p.cos + py * p.sin
  const ly = -px * p.sin + py * p.cos
  const y = ly - spine(lx, p.wag)
  const taper = lx > 0.05 ? 1 : 1 - 0.55 * ((0.05 - lx) / 0.75)
  const body = ellipse(lx, y / taper, 0.05, 0, 0.75, 0.27) * taper
  if (body < 0) {
    const eye = Math.hypot(lx - 0.56, Math.abs(y) - 0.13)
    if (eye < 0.06) return { k: 0.08, w: 0, m: 0.2 }
    // Kohaku patches: orange islands on white, fixed to the body.
    const patch = Math.sin(lx * 5.5 + 1.3) * Math.sin(y * 7 - 0.5) + 0.5 * Math.sin(lx * 9 - 2)
    const { k, w } = shade(body)
    return patch > 0.15 ? { k: k + 0.05, w: w * 0.5, m: 0.95 } : { k, w: w + 0.16, m: 0.12 }
  }
  const fin = Math.min(tail(lx, y), fins(lx, y, p.fin))
  if (fin < 0) {
    const streaks = 0.85 + 0.15 * Math.sin(Math.atan2(y, lx + 0.6) * 18 + time)
    return { k: 0.4 * streaks, w: 0, m: 0.75 }
  }
  const d = Math.min(body, fin)
  return d < 0.2 ? { k: 0.28 * Math.exp(-d * 25), w: 0, m: 0.5 } : null
}

function sample(u0: number, v0: number, p: Pose, time: number): Sample {
  const u = u0 / S
  const v = v0 / S
  for (const [cx, cy, r, turn] of PADS) {
    const [qx, qy] = rotate(u, v, cx, cy, -turn)
    const notch = qx > cx && Math.abs(qy - cy) < (qx - cx) * 0.35
    const d = Math.hypot(u - cx, v - cy) - r
    if (d < 0 && !notch) return { k: d > -0.06 ? 0.55 : 0.4, w: 0, m: 0.35 }
  }
  const f = fish(u, v, p, time)
  if (f && f.k > 0.06) return f
  let k = 0
  for (const r of p.ripples) {
    const ring = Math.abs(Math.hypot(u - r.x, v - r.y) - (0.15 + r.age * 0.9))
    if (ring < 0.05) k = Math.max(k, 0.24 * (1 - r.age))
  }
  return { k, w: 0, m: clamp(0.4 + 0.2 * Math.sin(u + time * 0.3), 0, 1) }
}

export const koi: Creature = {
  id: 'koi',
  label: 'Koi',
  bounds: { top: -1.9 * S, bottom: 1.9 * S, left: -2.4 * S, right: 2.4 * S },
  prepare,
  sample: sample as Creature['sample'],
}
