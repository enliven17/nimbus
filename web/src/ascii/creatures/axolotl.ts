import type { Creature, Sample } from '../engine'
import { capsule, chain, clamp, ellipse, pulse, rotate, shade, smin, type Joint } from '../sdf'

// Axo, the mascot: an axolotl floating side-on, facing right. Wide smiling head, two small
// eyes (three-quarter view), three feathery gill stalks per side as the brightest feature,
// stubby paddling legs, a finned tail that undulates, and bubbles rising from the snout.

const S = 1.2
/** Shifts the body so its middle, not the head, sits on the anchor. */
const CENTER_X = -0.4
const JOINTS = 16
const BODY_FROM = 0.55
const BODY_LEN = 2.65
const GILLS = [
  { x: 0.58, y: -0.3, a: -1.4, len: 0.62 },
  { x: 0.5, y: -0.18, a: -2.15, len: 0.68 },
  { x: 0.46, y: -0.04, a: -2.75, len: 0.6 },
] as const
const BUBBLES = 4
const BUBBLE_PERIOD = 4.5
const NONE: Sample = { k: 0, w: 0, m: 0 }

const spine = (s: number, time: number) => 0.16 * s * s * Math.sin(s * 5 - time * 2.2)
const spineAt = (x: number, time: number) => spine(clamp((BODY_FROM - x) / BODY_LEN, 0, 1), time)

function prepare(time: number) {
  const body: Joint[] = []
  const fin: Joint[] = []
  for (let i = 0; i < JOINTS; i++) {
    const s = i / (JOINTS - 1)
    const x = BODY_FROM - BODY_LEN * s
    const y = spine(s, time)
    // Thin neck, fuller torso, then a long taper.
    const r = s < 0.3 ? 0.24 + 0.2 * s : 0.27 * Math.pow(1 - (s - 0.3) / 0.7, 1.1) + 0.02
    body.push({ x, y, r })
    fin.push({ x, y, r: r + (s > 0.15 ? 0.2 * Math.pow(Math.sin((Math.PI * (s - 0.15)) / 0.85), 0.7) + 0.03 : 0) })
  }
  // Gills flutter faster for 1.2 s every 7 s; the extra phase accumulates so motion stays continuous.
  const cycle = Math.floor(time / 7)
  const burst = clamp((time - cycle * 7 - 5) / 1.2, 0, 1)
  const gill = time * 2.2 + (cycle + burst) * 6
  const bubbles = Array.from({ length: BUBBLES }, (_, j) => {
    const age = (((time + (j * BUBBLE_PERIOD) / BUBBLES) % BUBBLE_PERIOD) + BUBBLE_PERIOD) % BUBBLE_PERIOD / BUBBLE_PERIOD
    return { x: 1.25 + 0.1 * Math.sin(age * 9 + j * 2), y: -0.05 - age * 2.5, r: j % 2 ? 0.05 : 0.075, age }
  })
  return {
    body,
    fin,
    gill,
    flutter: 0.12 + 0.12 * Math.sin(burst * Math.PI),
    bob: 0.06 * Math.sin(time * 0.9),
    dx: 0.15 * Math.sin(time * 0.2),
    open: 1 - pulse(time % 5.1, 4.2, 0.22),
    paddle: 0.3 * Math.sin(time * 1.5),
    bubbles,
  }
}

type Pose = ReturnType<typeof prepare>

/** One side's gill fan: bright stalk axis with a zigzag fringe of fronds. */
function gills(x: number, y: number, p: Pose, far: boolean): Sample | null {
  let best: Sample | null = null
  for (let i = 0; i < GILLS.length; i++) {
    const g = GILLS[i]!
    const a = g.a + (far ? 0.4 : 0) + p.flutter * Math.sin(p.gill + i * 0.9 + (far ? 1.4 : 0))
    const len = g.len * (far ? 0.85 : 1)
    const bx = g.x + (far ? 0.08 : 0)
    const by = g.y - (far ? 0.06 : 0)
    const { d, h } = capsule(x, y, bx, by, bx + Math.cos(a) * len, by + Math.sin(a) * len)
    const fringe = h > 0.12 ? 0.05 + 0.08 * Math.abs(Math.sin(h * Math.PI * 5)) * (1 - 0.3 * h) : 0.04
    const s: Sample =
      d < 0.035 ? { k: 0.92, w: 0.55, m: 1 }
      : d < fringe ? { k: 0.7, w: 0.3, m: 0.95 }
      : { k: 0.3 * Math.exp(-(d - fringe) * 25), w: 0, m: 0.9 }
    if (!best || s.k > best.k) best = s
  }
  return best && far ? { ...best, k: best.k * 0.6, w: best.w * 0.4 } : best
}

function legs(x: number, y: number, p: Pose, time: number) {
  const leg = (hx: number, sign: number, far: boolean) => {
    const hy = 0.18 + spineAt(hx, time)
    const [lx, ly] = rotate(x, y, hx, hy, -sign * p.paddle)
    const end = hx + (far ? -0.08 : 0.1)
    return capsule(lx, ly, hx, hy, end, hy + 0.3).d - (far ? 0.06 : 0.075)
  }
  return {
    near: Math.min(leg(0.3, 1, false), leg(-0.7, -1, false)),
    far: Math.min(leg(0.12, -1, true), leg(-0.88, 1, true)),
  }
}

function face(x: number, y: number, p: Pose): Sample | null {
  if (p.open > 0.3) {
    if (Math.hypot(x - 1.0, y + 0.16) < 0.075) return { k: 0.03, w: 0, m: 0.2 }
    if (Math.hypot(x - 1.22, y + 0.24) < 0.055) return { k: 0.05, w: 0, m: 0.2 }
  }
  // Smile: lower arc of a circle under the snout.
  const angle = Math.atan2(y + 0.1, x - 1.1)
  if (angle > 0.25 && angle < 1.9 && Math.abs(Math.hypot(x - 1.1, y + 0.1) - 0.2) < 0.035) {
    return { k: 0.12, w: 0, m: 0.3 }
  }
  return null
}

function bubble(x: number, y: number, p: Pose): Sample | null {
  for (const b of p.bubbles) {
    const d = Math.abs(Math.hypot(x - b.x, y - b.y) - b.r)
    if (d < 0.03) return { k: 0.5 * (1 - b.age * 0.6), w: 0.25, m: 0.6 }
  }
  return null
}

function sample(u: number, v: number, p: Pose, time: number): Sample {
  const x = u / S + CENTER_X - p.dx
  const y = v / S - p.bob
  if (y < -0.95) return bubble(x, y, p) ?? NONE
  const near = gills(x, y, p, false)
  if (near && near.k > 0.5) return near
  const head = ellipse(x, y, 0.88, -0.05, 0.55, 0.4)
  const body = x < 0.75 ? smin(head, chain(x, y, p.body, 0.06), 0.15) : head
  const limb = legs(x, y, p, time)
  const solid = Math.min(body, limb.near)
  if (solid < 0) {
    const f = head < 0.05 ? face(x, y, p) : null
    if (f) return f
    let { k, w } = shade(solid)
    if (limb.near < 0 && Math.abs(body) < 0.03) k *= 0.6
    k *= 0.9 + 0.1 * Math.sin(x * 17) * Math.sin(y * 23)
    if (y > spineAt(x, time) + 0.08 && x < 0.9) w += 0.15
    return { k, w, m: clamp(0.25 + 0.1 * Math.sin(time * 0.5 + x * 2), 0, 1) }
  }
  const far = gills(x, y, p, true)
  if (far && far.k > 0.25) return far
  if (limb.far < 0) return { k: 0.32, w: 0, m: 0.3 }
  const fin = chain(x, y, p.fin, 0.06)
  if (fin < 0) return { k: 0.36 + 0.08 * Math.sin(y * 30 + time), w: 0, m: 0.55 }
  const glow = shade(Math.min(solid, fin))
  return [near, far, bubble(x, y, p)].reduce<Sample>((a, s) => (s && s.k > a.k ? s : a), { ...glow, m: 0.4 })
}

export const axolotl: Creature = {
  id: 'axolotl',
  label: 'Axo',
  bounds: { top: -2.75 * S, bottom: 0.85 * S, left: -2.05 * S, right: 2.05 * S },
  prepare,
  sample: sample as Creature['sample'],
}
