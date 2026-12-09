import type { Creature, Sample } from '../engine'
import type { Stimulus } from '../field'
import { capsule, chain, clamp, ellipse, pulse, rotate, shade, smin, triangle, type Joint } from '../sdf'

// Sitting cat, front view: glowing eyes with slit pupils and a slow blink, ears that
// flick now and then, whiskers, a white bib and a tail swishing at its side.

const S = 1.3
const NECK = [0, -0.1] as const
const TAIL_POINTS = 12
const WHISKERS = [
  [0.62, -0.34],
  [0.66, -0.24],
  [0.6, -0.13],
] as const

function prepare(time: number, touch?: Stimulus) {
  const excite = touch?.excite ?? 0
  const swish = 0.05 + 0.25 * Math.sin(time * 1.3) + 0.08 * Math.sin(time * 3.1)
  const tail: Joint[] = Array.from({ length: TAIL_POINTS }, (_, i) => {
    const s = i / (TAIL_POINTS - 1)
    return {
      x: 0.5 + 0.85 * s - 0.2 * s * s * s + swish * s * s,
      y: 1.2 - 0.1 * s - 1.0 * s * s,
      r: 0.1 - 0.035 * s,
    }
  })
  // Every third blink is a long, slow "I trust you" blink.
  const cycle = Math.floor(time / 4.7)
  const blinkLength = cycle % 3 === 2 ? 0.9 : 0.22
  // Touched: eyes wide open and fixed on the finger, ears flattened back.
  const open = excite > 0.2 ? 1 : 1 - pulse(time - cycle * 4.7, 3.6, blinkLength)
  const flick = (start: number) => -0.4 * (pulse(time % 5.3, start, 0.18) + pulse(time % 5.3, start + 0.25, 0.18))
  return {
    tail,
    open,
    tilt: 0.08 * Math.sin(time * 0.35) + 0.04 * Math.sin(time * 0.9),
    breath: 1 + 0.02 * Math.sin(time * 1.2),
    look: excite > 0.2 ? 0.045 * Math.sign(touch?.u ?? 0) : 0.03 * Math.sin(time * 0.5),
    ears: [flick(1.2) - 0.6 * excite, flick(3.9) - 0.6 * excite] as const,
  }
}

type Pose = ReturnType<typeof prepare>

function ear(x: number, y: number, angle: number) {
  const [ex, ey] = rotate(x, y, 0.29, -0.7, -angle)
  const outer = triangle(ex, ey, 0.48, -0.58, 0.1, -0.8, 0.42, -1.1)
  const inner = triangle(ex, ey, 0.4, -0.64, 0.2, -0.76, 0.39, -0.97)
  return { outer, inner }
}

function head(u: number, v: number, p: Pose, time: number): Sample | null {
  const [hu, hv] = rotate(u, v, NECK[0], NECK[1], -p.tilt)
  const x = Math.abs(hu)
  const e = ear(x, hv, p.ears[hu < 0 ? 0 : 1])
  const skull = smin(ellipse(x, hv, 0, -0.42, 0.5, 0.42), e.outer, 0.04)
  let whisker = 1
  for (const [wx, wy] of WHISKERS) whisker = Math.min(whisker, capsule(x, hv, 0.12, -0.26, wx, wy).d)
  if (skull >= 0) {
    if (whisker < 0.045) return { k: 0.42, w: 0.25, m: 0.3 }
    return skull > 0.2 ? null : { ...shade(skull), m: 0.3 }
  }

  const eyeY = hv + 0.45
  const eye = ellipse(x, hv, 0.19, -0.45, 0.12, 0.085 * Math.max(0.05, p.open))
  if (p.open > 0.15 && eye < 0) {
    const slit = Math.abs(x - 0.19 - (hu < 0 ? -p.look : p.look)) < 0.035
    return slit ? { k: 0.04, w: 0, m: 0.9 } : { k: 0.85, w: 0.45, m: 0.9 }
  }
  if (p.open <= 0.15 && Math.abs(eyeY) < 0.03 && Math.abs(x - 0.19) < 0.12) return { k: 0.12, w: 0, m: 0.3 }
  if (triangle(x, hv, 0, -0.3, 0.065, -0.3, 0, -0.23) < 0) return { k: 0.72, w: 0.1, m: 1 }
  if (capsule(x, hv, 0, -0.23, 0.08, -0.17).d < 0.022) return { k: 0.15, w: 0, m: 0.3 }
  if (whisker < 0.035) return { k: 0.75, w: 0.4, m: 0.3 }
  if (e.inner < 0) return { k: 0.38, w: 0, m: 0.85 }

  let { k, w } = shade(skull)
  if (hv < -0.62 && x < 0.2) k *= 0.8 + 0.2 * Math.cos(x * 30)
  if (ellipse(x, hv, 0.07, -0.21, 0.09, 0.06) < 0) w += 0.2
  return { k, w, m: clamp(0.3 + 0.1 * Math.sin(time * 0.4 + hv * 4), 0, 1) }
}

function body(u: number, v: number, p: Pose): Sample | null {
  const x = Math.abs(u)
  let d = ellipse(x, v, 0, 0.55, 0.6, 0.78 * p.breath)
  d = smin(d, ellipse(x, v, 0.42, 0.98, 0.38, 0.32), 0.1)
  d = smin(d, ellipse(x, v, 0, -0.1, 0.26, 0.2), 0.12)
  d = Math.max(d, v - 1.28)
  if (u > 0.3) d = smin(d, chain(u, v, p.tail, 0.03), 0.04)
  if (d > 0.2) {
    const ground = ellipse(u, v, 0.15, 1.31, 1.05, 0.06)
    return ground < 0 ? { k: 0.2, w: 0, m: 0.5 } : null
  }
  if (d >= 0) return { ...shade(d), m: 0.5 }
  let { k, w } = shade(d)
  k *= 0.88 + 0.12 * Math.sin(v * 12 + x * 4)
  const leg = Math.min(capsule(x, v, 0.16, 0.45, 0.17, 1.17).d - 0.1, ellipse(x, v, 0.18, 1.2, 0.14, 0.08))
  if (Math.abs(leg) < 0.025) k *= 0.55
  if (ellipse(x, v, 0, 0.18, 0.28, 0.34) < 0) w += 0.2
  return { k, w, m: clamp(0.35 + v * 0.25, 0, 1) }
}

function sample(u0: number, v0: number, p: Pose, time: number): Sample {
  const u = u0 / S
  const v = v0 / S
  const h = v < 0.1 ? head(u, v, p, time) : null
  if (h && h.k > 0.3) return h
  const b = body(u, v, p)
  if (!h) return b ?? { k: 0, w: 0, m: 0 }
  return b && b.k > h.k ? b : h
}

export const cat: Creature = {
  id: 'cat',
  label: 'Cat',
  bounds: { top: -1.25 * S, bottom: 1.42 * S, left: -0.95 * S, right: 1.75 * S },
  prepare,
  sample: sample as Creature['sample'],
}
