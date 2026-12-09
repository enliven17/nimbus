// Window-level pointer tracking for a canvas that sits behind the UI (pointer-events: none).
// Taps spawn shockwaves, drags leave a trail plus weak waves, presses near the creature
// register a touch it reacts to.

import type { Creature, Layout } from './engine'
import { aliveRipples, aliveTrail, type Ripple, type Touch, type TrailPoint } from './field'

const MAX_RIPPLES = 10
const MAX_TRAIL = 48
const TRAIL_SPACING = 8
const DRAG_RIPPLE_EVERY = 0.15
/** A held finger re-startles the creature at most this often. */
const RETOUCH_AFTER = 1.5
const BOUNDS_SLACK = 0.3

export type PointerState = {
  ripples: readonly Ripple[]
  trail: readonly TrailPoint[]
  touch: Touch | null
  /** Current press position in canvas px, null when not pressed. */
  pointer: readonly [number, number] | null
}

type Scene = { layout: Layout; creature: Creature; time: number }

export function touchFor(scene: Scene, x: number, y: number): Touch | null {
  const { layout, creature, time } = scene
  const u = (x - layout.width * layout.anchorX) / layout.scale
  const v = (y - layout.height * layout.anchorY) / layout.scale
  const b = creature.bounds
  const inside =
    u > b.left - BOUNDS_SLACK && u < b.right + BOUNDS_SLACK && v > b.top - BOUNDS_SLACK && v < b.bottom + BOUNDS_SLACK
  return inside ? { u, v, born: time } : null
}

export function trackPointer(canvas: HTMLCanvasElement, scene: () => Scene | null) {
  const state: PointerState = { ripples: [], trail: [], touch: null, pointer: null }
  let rect = canvas.getBoundingClientRect()
  let down = false
  let lastWave = -Infinity

  const at = (e: PointerEvent): [number, number] => [e.clientX - rect.left, e.clientY - rect.top]
  const wave = (x: number, y: number, born: number, strength: number) => {
    state.ripples = [...state.ripples, { x, y, born, strength }].slice(-MAX_RIPPLES)
    lastWave = born
  }
  const startle = (s: Scene, x: number, y: number) => {
    if (state.touch && s.time - state.touch.born < RETOUCH_AFTER) return
    state.touch = touchFor(s, x, y) ?? state.touch
  }

  const onDown = (e: PointerEvent) => {
    const s = scene()
    if (!s) return
    rect = canvas.getBoundingClientRect()
    down = true
    const [x, y] = at(e)
    state.pointer = [x, y]
    wave(x, y, s.time, 1)
    state.trail = [...state.trail, { x, y, born: s.time }].slice(-MAX_TRAIL)
    startle(s, x, y)
  }
  const onMove = (e: PointerEvent) => {
    const s = scene()
    if (!s || !down) return
    const [x, y] = at(e)
    state.pointer = [x, y]
    const last = state.trail[state.trail.length - 1]
    if (!last || Math.hypot(x - last.x, y - last.y) >= TRAIL_SPACING) {
      state.trail = [...state.trail, { x, y, born: s.time }].slice(-MAX_TRAIL)
    }
    if (s.time - lastWave > DRAG_RIPPLE_EVERY) wave(x, y, s.time, 0.3)
    startle(s, x, y)
  }
  const onUp = () => {
    down = false
    state.pointer = null
  }

  const opts = { passive: true } as const
  window.addEventListener('pointerdown', onDown, opts)
  window.addEventListener('pointermove', onMove, opts)
  window.addEventListener('pointerup', onUp, opts)
  window.addEventListener('pointercancel', onUp, opts)
  return {
    state,
    prune(time: number) {
      state.ripples = aliveRipples(state.ripples, time)
      state.trail = aliveTrail(state.trail, time)
    },
    dispose() {
      window.removeEventListener('pointerdown', onDown)
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
    },
  }
}
