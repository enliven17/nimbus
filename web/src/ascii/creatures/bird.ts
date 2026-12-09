import type { Creature, Sample } from '../engine'
import type { Stimulus } from '../field'
import { capsule, clamp, ease, ellipse, lerp, rotate, shade, smin, triangle } from '../sdf'

// Small songbird on a wire, side view. It hops along the wire (turning to face the hop),
// the wire bounces when it lands, its head snaps between tilts and now and then it
// stretches and flaps its wings.

const S = 1.6
const WIRE_Y = 0.55
const HOP = 2.6
const HOP_TIME = 0.38
const SPOTS = [0, 0.45, 0.9, 0.45, 0, -0.45, -0.9, -0.45] as const
const TILTS = [0, 0.35, -0.25, 0.15, 0.4, -0.1] as const
const TILT_STEP = 0.9

function prepare(time: number, touch?: Stimulus) {
  // Touched: a burst of alarmed flapping that dies down.
  const alarm = touch ? Math.abs(Math.sin(touch.age * 16)) * 1.4 * touch.excite : 0
  const n = Math.floor(time / HOP)
  const sec = time - n * HOP
  const from = SPOTS[n % SPOTS.length]!
  const to = SPOTS[(n + 1) % SPOTS.length]!
  const h = clamp(sec / HOP_TIME, 0, 1)
  const since = sec - HOP_TIME
  const settle = since > 0 ? Math.exp(-since * 4) : 0
  // Every fourth perch it stretches with a burst of flaps.
  const stretch = n % 4 === 3 && sec > 1.2 && sec < 2 ? Math.abs(Math.sin(((sec - 1.2) / 0.8) * Math.PI * 3)) * 1.4 : 0
  const step = time / TILT_STEP
  const k = Math.floor(step)
  return {
    x: lerp(from, to, ease(h)),
    dir: to >= from ? 1 : -1,
    lift: h < 1 ? Math.sin(h * Math.PI) * 0.32 : 0,
    dip: 0.07 * settle * Math.cos(since * 14),
    flap: Math.max(h < 1 ? Math.sin(h * Math.PI) * 0.9 : 0, stretch, alarm),
    tailFlick: 0.4 * settle * Math.sin(since * 20),
    tilt: lerp(TILTS[k % TILTS.length]!, TILTS[(k + 1) % TILTS.length]!, ease(clamp((step - k) * 5, 0, 1))),
  }
}

type Pose = ReturnType<typeof prepare>

const wireY = (u: number, p: Pose) => WIRE_Y + (0.03 + p.dip) * Math.exp(-(u - p.x) * (u - p.x) * 1.5)

function head(bx: number, by: number, p: Pose): Sample | null {
  const [hx, hy] = rotate(bx, by, 0.22, -0.62, -p.tilt)
  if (Math.hypot(hx - 0.36, hy + 0.86) < 0.055) return { k: 0.04, w: 0, m: 0.2 }
  if (triangle(hx, hy, 0.46, -0.88, 0.46, -0.75, 0.7, -0.81) < 0) return { k: 0.75, w: 0.2, m: 1 }
  const d = Math.hypot(hx - 0.3, hy + 0.82) - 0.21
  return d < 0 ? { ...shade(d), m: 0.15 } : null
}

function wing(bx: number, by: number, p: Pose) {
  const [rx, ry] = rotate(bx, by, 0.08, -0.55, p.flap)
  const [wx, wy] = rotate(rx, ry, -0.06, -0.43, -0.3)
  return ellipse(wx, wy, -0.08, -0.43, 0.32, 0.14)
}

function figure(u: number, v: number, p: Pose): Sample | null {
  const bx = (u - p.x) * p.dir
  const by = v - (wireY(p.x, p) - 0.03 - p.lift)
  if (bx * bx + by * by > 2.2) return null
  const w = wing(bx, by, p)
  if (w < 0) return { k: w > -0.03 ? 0.35 : 0.62 + 0.1 * Math.sin(bx * 40), w: 0.05, m: 0.35 }
  const h = head(bx, by, p)
  if (h) return h
  const [tx, ty] = rotate(bx, by, -0.28, -0.4, -p.tailFlick)
  const [cx, cy] = rotate(bx, by, 0, -0.42, 0.3)
  let d = smin(ellipse(cx, cy, 0, -0.42, 0.4, 0.28), Math.hypot(bx - 0.3, by + 0.82) - 0.21, 0.1)
  d = smin(d, triangle(tx, ty, -0.25, -0.52, -0.22, -0.3, -0.88, -0.1), 0.04)
  const legs = Math.min(capsule(bx, by, 0, -0.2, -0.02, 0).d, capsule(bx, by, 0.1, -0.2, 0.1, 0).d)
  if (d >= 0 && legs < 0.04) return { k: 0.45, w: 0, m: 0.6 }
  const s = shade(Math.min(d, w))
  const belly = d < 0 && by > -0.42 && bx > -0.15
  return { k: s.k, w: belly ? s.w + 0.22 : s.w, m: belly ? 0.8 : 0.25 }
}

function sample(u0: number, v0: number, p: Pose): Sample {
  const u = u0 / S
  const v = v0 / S
  const b = figure(u, v, p)
  if (b && b.k > 0.3) return b
  const wire = Math.abs(v - wireY(u, p)) - 0.03
  const k = Math.max(b?.k ?? 0, wire < 0 ? 0.42 : 0.24 * Math.exp(-wire * 25))
  return b && b.k >= k ? b : { k, w: 0, m: 0.5 }
}

export const bird: Creature = {
  id: 'bird',
  label: 'Bird',
  bounds: { top: -1.45 * S, bottom: 0.8 * S, left: -8, right: 8 },
  prepare,
  sample: sample as Creature['sample'],
}
