import { describe, expect, it } from 'vitest'
import { CREATURE_LIST, CREATURE_MAP } from './creatures'
import { createStyler, frame, type Layout, type Palette } from './engine'
import {
  aliveRipples,
  ambient,
  bayer4,
  edgeGlyph,
  excitedPhase,
  readAudio,
  recoil,
  RIPPLE_LIFE,
  RIPPLE_SPEED,
  rippleAt,
  stimulusFrom,
  STIMULUS_LIFE,
  trailGlow,
  TRAIL_LIFE,
} from './field'
import { touchFor } from './pointer'

const layout: Layout = { width: 360, height: 800, cw: 8, ch: 12, anchorX: 0.5, anchorY: 0.29, scale: 75.6 }
const palette: Palette = { a: [240, 140, 110], b: [250, 120, 90] }
const tap = { x: 100, y: 100, born: 0, strength: 1 }

describe('rippleAt', () => {
  it('peaks on the expanding ring and pushes outward', () => {
    const r = RIPPLE_SPEED * 0.5
    const on = rippleAt([tap], 100 + r, 100, 0.5)
    expect(on.lift).toBeGreaterThan(0.4)
    expect(on.dx).toBeGreaterThan(0)
    expect(Math.abs(on.dy)).toBeLessThan(1e-6)
    expect(rippleAt([tap], 100 + r + 80, 100, 0.5).lift).toBe(0)
    expect(rippleAt([tap], 100, 100 - r, 0.5).dy).toBeLessThan(0)
  })

  it('is silent before birth and after its life, and is pruned', () => {
    expect(rippleAt([tap], 100, 100, -0.1).lift).toBe(0)
    expect(rippleAt([tap], 100 + RIPPLE_SPEED * 1.7, 100, RIPPLE_LIFE + 0.1).lift).toBe(0)
    expect(aliveRipples([tap], RIPPLE_LIFE + 0.01)).toEqual([])
    expect(aliveRipples([tap], 0.5)).toHaveLength(1)
  })
})

describe('small helpers', () => {
  it('fades the trail from 1 to 0', () => {
    expect(trailGlow(0)).toBe(1)
    expect(trailGlow(TRAIL_LIFE / 2)).toBeLessThan(0.5)
    expect(trailGlow(TRAIL_LIFE + 0.01)).toBe(0)
  })

  it('bayer4 covers 16 distinct thresholds in [0, 1)', () => {
    const all = new Set<number>()
    for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) all.add(bayer4(c, r))
    expect(all.size).toBe(16)
    expect(Math.max(...all)).toBeLessThan(1)
    expect(bayer4(5, 6)).toBe(bayer4(1, 2))
  })

  it('picks contour glyphs from the gradient', () => {
    expect(edgeGlyph(0, 1, 8, 12)).toBe('-')
    expect(edgeGlyph(0, -1, 8, 12)).toBe('_')
    expect(edgeGlyph(1, 0, 8, 12)).toBe('|')
    expect(edgeGlyph(0.5, 0.75, 8, 12)).toBe('/')
    expect(edgeGlyph(-0.5, 0.75, 8, 12)).toBe('\\')
    expect(edgeGlyph(0.01, 0.01, 8, 12)).toBeNull()
  })

  it('keeps ambient light in range and dark at the bottom of the screen', () => {
    for (const [x, y, t] of [[10, 10, 0], [180, 300, 5], [350, 600, 99]] as const) {
      const a = ambient(x, y, t, 360, 800)
      expect(a.level).toBeGreaterThanOrEqual(0)
      expect(a.level).toBeLessThanOrEqual(1)
    }
    expect(ambient(180, 790, 3, 360, 800).level).toBe(0)
  })

  it('reads missing or bad audio as silence and clamps loud values', () => {
    expect(readAudio(undefined)).toEqual({ bass: 0, mid: 0, high: 0 })
    expect(readAudio({ bass: Number.NaN, mid: -1, high: 3 })).toEqual({ bass: 0, mid: 0, high: 1 })
  })
})

describe('touch reactions', () => {
  it('turns a recent touch into a fading stimulus', () => {
    const touch = { u: 1, v: 0, born: 2 }
    expect(stimulusFrom(null, 2)).toBeNull()
    expect(stimulusFrom(touch, 2)?.excite).toBe(1)
    expect(stimulusFrom(touch, 2 + STIMULUS_LIFE + 0.1)).toBeNull()
  })

  it('recoils away from the finger and returns home', () => {
    const at = (age: number) => recoil({ u: 1, v: 0, age, excite: Math.exp(-age) })
    expect(at(0)[0]).toBeCloseTo(0)
    expect(at(0.4)[0]).toBeLessThan(-0.2)
    expect(Math.abs(at(STIMULUS_LIFE)[0])).toBeLessThan(1e-9)
    expect(recoil(null)).toEqual([0, 0])
  })

  it('excited phase ends on whole turns so cycles never jump', () => {
    const end = excitedPhase({ u: 0, v: 0, age: STIMULUS_LIFE, excite: 0 }, 2)
    expect(Math.abs(Math.sin(end))).toBeLessThan(0.05)
    expect(excitedPhase(null, 2)).toBe(0)
  })

  it('registers touches only near the creature', () => {
    const scene = { layout, creature: CREATURE_MAP.get('axolotl')!, time: 7 }
    const touch = touchFor(scene, 180, 232)
    expect(touch?.born).toBe(7)
    expect(touch?.u).toBeCloseTo(0)
    expect(touch?.v).toBeCloseTo(0)
    expect(touchFor(scene, 180, 760)).toBeNull()
  })
})

describe('frame effects', () => {
  const axo = CREATURE_MAP.get('axolotl')!
  const run = (fx?: Parameters<typeof frame>[5]) => frame(layout, 6, axo, palette, createStyler(false), fx)

  it('looks exactly normal when audio is silent and nothing is touched', () => {
    expect(run({ bass: 0, high: 0, ripples: [], stimulus: null })).toEqual(run())
  })

  it('bass makes the creature bigger', () => {
    expect(run({ bass: 1 }).length).toBeGreaterThan(run().length)
  })

  it('a passing shockwave and a touch both change the frame', () => {
    const wave = { x: 180, y: 232, born: 5.75, strength: 1 }
    expect(run({ ripples: [wave] })).not.toEqual(run())
    expect(run({ stimulus: { u: 1, v: 0, age: 0.4, excite: 0.6 } })).not.toEqual(run())
  })

  it.each(CREATURE_LIST.map((c) => [c.id, c] as const))('%s reacts to a touch', (_, creature) => {
    const still = frame(layout, 6, creature, palette, createStyler(false))
    const startled = frame(layout, 6, creature, palette, createStyler(false), {
      stimulus: { u: -0.5, v: -0.2, age: 0.35, excite: Math.exp(-0.35 * 1.4) },
    })
    expect(startled).not.toEqual(still)
  })
})

import { asleep } from './AsciiBackground'
describe('asleep', () => {
  it('holds a still frame 3 s after the last touch, music or change', () => {
    expect(asleep(0)).toBe(false)
    expect(asleep(2.9)).toBe(false)
    expect(asleep(3)).toBe(true)
  })
})
