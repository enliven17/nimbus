import type { Creature, Sample } from '../engine'
import type { Stimulus } from '../field'
import { capsule, chain, clamp, ellipse, smin, type Joint } from '../sdf'

// Chameleon on a branch: breathing body, curling tail, wandering turret eye, tongue strike.

const TAIL_POINTS = 26
const LEAVES = [
  [-2.1, 0.78],
  [1.9, 0.8],
  [2.5, 1.02],
] as const

function prepare(time: number, touch?: Stimulus) {
  const tongueCycle = (time % 6.5) / 6.5
  const tongue =
    tongueCycle > 0.82 && tongueCycle < 0.92 ? Math.sin(((tongueCycle - 0.82) / 0.1) * Math.PI) : 0
  const look = time * 0.7
  const turns = 1.12 + 0.22 * Math.sin(time * 0.5)
  const tail: Joint[] = [{ x: -0.85, y: 0.05, r: 0.17 }]
  for (let i = 0; i < TAIL_POINTS; i++) {
    const s = i / (TAIL_POINTS - 1)
    const angle = -Math.PI / 2 - s * turns * Math.PI * 2
    const r = 0.4 * (1 - 0.78 * s)
    tail.push({ x: -1.5 + Math.cos(angle) * r, y: 0.45 + Math.sin(angle) * r, r: 0.15 * (1 - s * 0.7) })
  }
  return {
    bob: Math.sin(time * 1.3) * 0.025,
    breath: 1 + Math.sin(time * 1.1) * 0.03,
    sway: Math.sin(time * 0.25) * 0.15,
    ...gaze(look, touch),
    // Touched: the eye locks on and the tongue strikes at once.
    tongue: Math.max(tongue, touch ? Math.sin(Math.min(1, Math.max(0, touch.age - 0.1) / 0.5) * Math.PI) : 0) * 2.1,
    tail,
  }
}

function gaze(look: number, touch?: Stimulus) {
  if (!touch || touch.excite < 0.2) return { pupilX: Math.cos(look) * 0.07, pupilY: Math.sin(look * 1.3) * 0.05 }
  const dx = touch.u - 1.08
  const dy = touch.v + 0.16
  const d = Math.hypot(dx, dy) || 1
  return { pupilX: (dx / d) * 0.07, pupilY: (dy / d) * 0.05 }
}

type Pose = ReturnType<typeof prepare>

function bodyDistance(u: number, v: number, p: Pose) {
  const b = p.breath
  let d = ellipse(u, v, 0, -0.05, 1.0 * b, 0.6 * b)
  d = smin(d, ellipse(u, v, 1.0, -0.12, 0.5, 0.4), 0.14)
  d = smin(d, ellipse(u, v, 0.72, -0.42, 0.32, 0.26), 0.1)
  d = smin(d, Math.hypot(u - 1.38, v) - 0.2, 0.1)
  // Dorsal crest bumps along the top of the back.
  for (let i = 0; i < 9; i++) {
    const cu = -0.85 + i * 0.2
    const cv = -0.05 - 0.6 * b * Math.sqrt(Math.max(0, 1 - cu * cu)) - 0.02
    d = Math.min(d, Math.hypot(u - cu, v - cv) - 0.065)
  }
  return u < -0.6 ? smin(d, chain(u, v, p.tail, 0.06), 0.06) : d
}

function sample(u0: number, v0: number, p: Pose, time: number): Sample {
  const u = u0 - p.sway
  const v = v0 - p.bob
  const body = bodyDistance(u, v, p)
  const legs = Math.min(
    capsule(u, v, 0.55, 0.35, 0.72, 0.86).d - 0.1,
    capsule(u, v, -0.5, 0.38, -0.68, 0.86).d - 0.1,
  )
  const farLegs = Math.min(
    capsule(u, v, 0.32, 0.4, 0.4, 0.86).d - 0.075,
    capsule(u, v, -0.78, 0.32, -0.92, 0.86).d - 0.075,
  )

  let k = 0
  let w = 0
  const m = clamp(0.5 - u * 0.28 + 0.12 * Math.sin(v * 5 + time), 0, 1)
  if (body < 0) {
    const stripes = 0.8 + 0.2 * Math.sin(u * 7.5 - v * 3 + time * 0.8)
    k = (0.5 + 0.3 * Math.exp(body * 12)) * stripes
    w = 0.06 + 0.12 * Math.exp(body * 16)
  } else k = 0.3 * Math.exp(-body * 25)

  if (legs < 0) k = Math.max(k, 0.5 + 0.2 * Math.exp(legs * 14))
  else if (farLegs < 0) k = Math.max(k, 0.3)

  // Turret eye: bright ring, lit iris, dark wandering pupil.
  const eye = Math.hypot(u - 1.08, v + 0.16)
  if (Math.abs(eye - 0.19) < 0.04) {
    k = 0.85
    w = 0.7
  } else if (eye < 0.19) {
    k = Math.hypot(u - 1.08 - p.pupilX, v + 0.16 - p.pupilY) < 0.075 ? 0 : 0.55
    w = 0.3
  }

  if (capsule(u, v, 1.05, 0.12, 1.55, 0.04).d < 0.03) k *= 0.25
  if (p.tongue > 0.05) {
    const tipX = 1.55 + p.tongue
    const tipY = 0.04 - p.tongue * 0.05
    const tongue = Math.min(
      capsule(u, v, 1.5, 0.04, tipX, tipY).d - 0.035,
      Math.hypot(u - tipX, v - tipY) - 0.085,
    )
    if (tongue < 0) {
      k = 0.95
      w = 0.5
    }
  }

  const branch = Math.abs(v - 0.92 - 0.04 * Math.sin(u * 1.3)) - 0.05
  if (branch < 0 && k < 0.3) {
    k = 0.3
    w = 0
  }
  for (const [lu, lv] of LEAVES) {
    if (ellipse(u, v, lu, lv, 0.22, 0.09) < 0 && k < 0.36) k = 0.36
  }
  return { k, w, m }
}

export const chameleon: Creature = {
  id: 'chameleon',
  label: 'Chameleon',
  bounds: { top: -1.1, bottom: 1.2, left: -2.6, right: 4 },
  prepare,
  sample: sample as Creature['sample'],
}
