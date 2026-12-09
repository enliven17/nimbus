import type { Creature, Sample } from '../engine'
import { excitedPhase, type Stimulus } from '../field'
import { capsule, chain, clamp, ellipse, pulse, smin, type Joint } from '../sdf'

// Axo, the mascot: a chibi axolotl floating side-on, facing right. Built for ~8x12 px
// cells: the big head is creased off from the body, eyes and smile are the only "hot"
// face cells and the eyes sit in a ring of empty cells, and the 3+3 gill spikes are the
// brightest feature with no glow, so empty cells keep them apart.

const S = 1.55
/** Local point that sits on the anchor (the middle of the silhouette). */
const CENTER_X = -0.2
const CENTER_Y = -0.22
const TAIL_JOINTS = 10
const NONE: Sample = { k: 0, w: 0, m: 0 }
const HOT: Sample = { k: 1, w: 0.7, m: 1 }

type Gill = { x: number; y: number; a: number; len: number; far: boolean }
const GILLS: readonly Gill[] = [
  { x: 0.2, y: -0.38, a: -2.0, len: 0.45, far: false },
  { x: 0.1, y: -0.22, a: -2.45, len: 0.47, far: false },
  { x: 0.06, y: -0.05, a: -2.85, len: 0.42, far: false },
  { x: 0.62, y: -0.5, a: -0.95, len: 0.36, far: true },
  { x: 0.5, y: -0.52, a: -1.3, len: 0.4, far: true },
  { x: 0.38, y: -0.5, a: -1.65, len: 0.38, far: true },
]
const EYES = [
  [0.6, -0.22],
  [0.9, -0.27],
] as const
const LEGS = [
  [0.18, 0.44, false],
  [-0.45, 0.44, false],
  [0.0, 0.4, true],
  [-0.63, 0.4, true],
] as const
const BUBBLES = 3
const BUBBLE_PERIOD = 5

function prepare(time: number, touch?: Stimulus) {
  const excite = touch?.excite ?? 0
  const tail: Joint[] = []
  const fin: Joint[] = []
  for (let i = 0; i < TAIL_JOINTS; i++) {
    const s = i / (TAIL_JOINTS - 1)
    const x = -0.6 - 0.8 * s
    const y = 0.08 - 0.04 * s + 0.1 * s * s * Math.sin(s * 4 - time * 2.2)
    const r = 0.2 * Math.pow(1 - s, 1.2) + 0.02
    tail.push({ x, y, r })
    fin.push({ x, y, r: r + 0.12 * Math.pow(Math.sin(Math.PI * s), 0.8) })
  }
  // Gills flutter faster for 1.2 s every 7 s; the extra phase accumulates so motion stays continuous.
  const cycle = Math.floor(time / 7)
  const burst = clamp((time - cycle * 7 - 5) / 1.2, 0, 1)
  const bubbles = Array.from({ length: BUBBLES }, (_, j) => {
    const age = (((time / BUBBLE_PERIOD + j / BUBBLES) % 1) + 1) % 1
    return { x: 1.15 + 0.08 * Math.sin(age * 9 + j * 2), y: -0.3 - age * 2.1, r: j % 2 ? 0.045 : 0.06 }
  })
  return {
    tail,
    fin,
    gill: time * 2.2 + (cycle + burst) * 6 + excitedPhase(touch ?? null, 2),
    flutter: 0.08 + 0.1 * Math.sin(burst * Math.PI) + 0.22 * excite,
    // Startled: a quick blink, then it faces the finger while it backs off.
    flip: excite > 0.3 && (touch?.u ?? 0) < 0,
    bob: 0.05 * Math.sin(time * 0.9),
    dx: 0.06 * Math.sin(time * 0.2),
    open: touch && touch.age > 0.05 && touch.age < 0.3 ? 0 : 1 - pulse(time % 5.1, 4.2, 0.22),
    paddle: 0.05 * Math.sin(time * 1.5),
    bubbles,
  }
}

type Pose = ReturnType<typeof prepare>

/** Signed distance to one feathery spike: thin stalk, periodic barbs, a bulb at the tip. */
function spike(x: number, y: number, g: Gill, a: number) {
  const ca = Math.cos(a)
  const sa = Math.sin(a)
  const along = (x - g.x) * ca + (y - g.y) * sa
  const perp = Math.abs(-(x - g.x) * sa + (y - g.y) * ca)
  if (along < -0.05 || along > g.len + 0.1) return 1
  const h = along / g.len
  const stalk = along >= 0 && h <= 1 ? perp - 0.045 * (1 - 0.3 * h) : 1
  const barb = h > 0.25 && h <= 1 && (h * 3.5) % 1 < 0.35 ? perp - 0.1 : 1
  return Math.min(stalk, barb, Math.hypot(along - g.len, perp) - 0.065)
}

function gills(x: number, y: number, p: Pose) {
  let near = 1
  let far = 1
  GILLS.forEach((g, i) => {
    const d = spike(x, y, g, g.a + p.flutter * Math.sin(p.gill + i * 1.1))
    if (g.far) far = Math.min(far, d)
    else near = Math.min(near, d)
  })
  return { near, far }
}

function face(x: number, y: number, p: Pose): Sample | null {
  for (const [ex, ey] of EYES) {
    const d = Math.hypot(x - ex, y - ey)
    if (p.open > 0.3) {
      if (d < 0.075) return HOT
      if (d < 0.15) return NONE
    } else if (Math.abs(y - ey) < 0.035 && Math.abs(x - ex) < 0.1) return HOT
  }
  const angle = Math.atan2(y + 0.06, x - 0.78)
  if (angle > 0.4 && angle < 2.7 && Math.abs(Math.hypot(x - 0.78, y + 0.06) - 0.21) < 0.045) return HOT
  return null
}

const fill = (d: number, base: number) =>
  d < 0 ? base + 0.18 * Math.exp(d * 10) : 0.16 * Math.exp(-d * 25)

function limbs(x: number, y: number, p: Pose) {
  let near = 1
  let far = 1
  // Short wide stubs; far legs are shorter so they read as behind.
  for (const [lx, bottom, isFar] of LEGS) {
    const d = capsule(x, y, lx, 0.26, lx + 0.04 + p.paddle, bottom).d - (isFar ? 0.06 : 0.08)
    if (isFar) far = Math.min(far, d)
    else near = Math.min(near, d)
  }
  return { near, far }
}

function sample(u: number, v: number, p: Pose, time: number): Sample {
  const x = (p.flip ? -u : u) / S + CENTER_X - p.dx
  const y = v / S + CENTER_Y - p.bob
  const g = gills(x, y, p)
  if (g.near < 0) return HOT
  if (g.far < 0) return HOT
  const head = ellipse(x, y, 0.55, -0.1, 0.52, 0.45)
  if (head < 0) return face(x, y, p) ?? { k: fill(head, 0.46), w: 0, m: 0.3 }
  // Empty cells around the spikes and along the neck crease keep shapes from merging.
  if (Math.min(g.near, g.far) < 0.045) return NONE
  const torso = ellipse(x, y, -0.2, 0.08, 0.5, 0.27)
  const trunk = x < -0.3 ? smin(torso, chain(x, y, p.tail, 0.06), 0.1) : torso
  const legs = limbs(x, y, p)
  if (trunk < 0) {
    if (head < 0.04) return NONE
    const speckle = 0.9 + 0.1 * Math.sin(x * 17) * Math.sin(y * 23)
    const m = clamp(0.3 + 0.1 * Math.sin(time * 0.5 + x * 2), 0, 1)
    return { k: fill(trunk, 0.38) * speckle, w: y > 0.16 && x > -0.6 ? 0.1 : 0, m }
  }
  if (legs.near < 0) return { k: 0.52, w: 0, m: 0.35 }
  if (legs.far < 0) return { k: 0.3, w: 0, m: 0.3 }
  const fin = x < -0.5 ? chain(x, y, p.fin, 0.05) : 1
  if (fin < 0) return { k: 0.26 + 0.06 * Math.sin(y * 30 + time), w: 0, m: 0.55 }
  for (const b of p.bubbles) {
    if (Math.hypot(x - b.x, y - b.y) < b.r) return { k: 0.45, w: 0.2, m: 0.6 }
  }
  return { k: fill(Math.min(head, trunk), 0), w: 0, m: 0.4 }
}

export const axolotl: Creature = {
  id: 'axolotl',
  label: 'Axo',
  bounds: { top: -2.25 * S, bottom: 0.8 * S, left: -1.4 * S, right: 1.6 * S },
  prepare,
  sample: sample as Creature['sample'],
}
