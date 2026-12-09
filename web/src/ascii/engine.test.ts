import { describe, expect, it } from 'vitest'
import { CREATURE_LIST } from './creatures'
import { createStyler, driftPalette, EDGE_GLYPHS, frame, RAMP, type Layout, type Palette } from './engine'
import { CREATURES } from './index'

const layout: Layout = { width: 400, height: 800, cw: 8, ch: 12, anchorX: 0.5, anchorY: 0.36, scale: 72 }
const palette: Palette = { a: [92, 226, 240], b: [164, 140, 255] }
const GLYPHS = new Set<string>([...RAMP.flat(), ...EDGE_GLYPHS])
const TIMES = [0, 1.7, 4, 5.9, 13.3, 60.25]

describe.each(CREATURE_LIST.map((c) => [c.id, c] as const))('%s', (_, creature) => {
  it.each(TIMES)('lights cells inside the canvas from the glyph set at t=%s', (time) => {
    const cells = frame(layout, time, creature, palette, createStyler(true))
    expect(cells.length).toBeGreaterThan(80)
    for (const c of cells) {
      expect(c.x).toBeGreaterThanOrEqual(0)
      expect(c.y).toBeGreaterThanOrEqual(0)
      expect(c.x).toBeLessThan(layout.width)
      expect(c.y).toBeLessThan(layout.height)
      expect(GLYPHS.has(c.glyph)).toBe(true)
      expect(c.color).not.toMatch(/NaN/)
    }
  })

  it('is deterministic for the same time and works on light walls', () => {
    const a = frame(layout, 7.3, creature, palette, createStyler(false))
    const b = frame(layout, 7.3, creature, palette, createStyler(false))
    expect(a).toEqual(b)
    expect(a.length).toBeGreaterThan(80)
  })

  it('moves over time', () => {
    const glyphs = (t: number) => frame(layout, t, creature, palette, createStyler(true)).map((c) => `${c.x},${c.y}`).join()
    expect(glyphs(3)).not.toEqual(glyphs(4.5))
  })
})

describe('registry and palette', () => {
  it('lists all creatures', () => {
    expect(CREATURES.map((c) => c.id)).toEqual(['axolotl', 'chameleon', 'jellyfish', 'koi', 'cat', 'bird'])
  })

  it('drifts between two palettes and returns to the first', () => {
    const other: Palette = { a: [10, 20, 30], b: [40, 50, 60] }
    expect(driftPalette(palette, other, 0)).toEqual(palette)
    expect(driftPalette(palette, other, 12)).toEqual(other)
  })
})
