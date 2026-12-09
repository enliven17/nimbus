import { useEffect, useRef, useState } from 'react'
import { createAtlas, type Atlas } from './atlas'
import { CREATURE_MAP, CREATURE_LIST } from './creatures'
import { createStyler, driftPalette, frame, type Layout, type Palette, type RGB } from './engine'

const FONT_STACK = '"Roboto Mono", ui-monospace, monospace'
const DUST_GLYPHS = ['.', '.', '.', '-', '-', "'", ',', '·'] as const
const DUST_ALPHA = { dark: [0.14, 0.24, 0.34, 0.44], light: [0.12, 0.2, 0.28, 0.36] } as const
const DUST_RGB = { dark: [150, 172, 205] as RGB, light: [80, 92, 115] as RGB }
const REDUCED_MOTION = '(prefers-reduced-motion: reduce)'
const FPS = 30
const START_TIME = 4

type Dust = { x: number; y: number; vx: number; vy: number; seed: number; glyph: string; level: number }

export type AsciiBackgroundProps = {
  /** Creature id from CREATURES; unknown ids fall back to Axo, the axolotl. */
  creature: string
  palette: Palette
  /** When set, colours drift slowly between `palette` and this. */
  palette2?: Palette
  dust?: RGB
  dark?: boolean
  anchorX?: number
  anchorY?: number
  /** Body unit as a fraction of the canvas width (capped by height). */
  size?: number
  grid?: boolean
  paused?: boolean
  className?: string
}

function useReducedMotion() {
  const [reduce, setReduce] = useState(() => typeof matchMedia === 'function' && matchMedia(REDUCED_MOTION).matches)
  useEffect(() => {
    if (typeof matchMedia !== 'function') return
    const query = matchMedia(REDUCED_MOTION)
    const onChange = () => setReduce(query.matches)
    query.addEventListener('change', onChange)
    return () => query.removeEventListener('change', onChange)
  }, [])
  return reduce
}

function makeDust(width: number, height: number, cw: number, ch: number): Dust[] {
  return Array.from({ length: Math.round(((width / cw) * (height / ch)) / 80) }, () => ({
    x: Math.random() * width,
    y: Math.random() * height,
    vy: 3 + Math.random() * 8,
    vx: (Math.random() - 0.5) * 3,
    seed: Math.random() * 6.28,
    glyph: DUST_GLYPHS[(Math.random() * DUST_GLYPHS.length) | 0]!,
    level: (Math.random() * 4) | 0,
  }))
}

/**
 * Full-bleed animated ASCII creature: glyph ramp on tinted tiles plus drifting dust.
 * 30 fps cap, pauses while the document is hidden, one still frame for reduced motion.
 */
export default function AsciiBackground(props: AsciiBackgroundProps) {
  const { anchorX = 0.5, anchorY = 0.36, size = 0.18, paused = false, className = '' } = props
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const live = useRef(props)
  const redraw = useRef(() => {})
  const reduce = useReducedMotion()

  // Theme props are read live by the loop, so changing them never restarts it.
  useEffect(() => {
    live.current = props
    redraw.current()
  })

  useEffect(() => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    const stylers = { dark: createStyler(true), light: createStyler(false) }
    const running = !reduce && !paused
    let time = START_TIME
    let dust: Dust[] = []
    let layout: Layout | null = null
    let atlas: Atlas | null = null
    let dpr = 1
    let raf = 0
    let last = 0

    const resize = () => {
      const rect = canvas.getBoundingClientRect()
      const width = Math.max(1, Math.round(rect.width))
      const height = Math.max(1, Math.round(rect.height))
      dpr = Math.min(2, window.devicePixelRatio || 1)
      canvas.width = Math.round(width * dpr)
      canvas.height = Math.round(height * dpr)
      const cw = width < 600 ? 8 : width < 1100 ? 9 : 10
      const ch = Math.round(cw * 1.5)
      layout = { width, height, cw, ch, anchorX, anchorY, scale: Math.min(width * size, height * 0.3) }
      atlas = createAtlas(cw, ch, dpr, `500 ${Math.round(ch * 0.74)}px ${FONT_STACK}`)
      dust = makeDust(width, height, cw, ch)
    }

    const render = () => {
      if (!layout || !atlas) return
      const { width, height, cw, ch } = layout
      const p = live.current
      const tone = p.dark ? 'dark' : 'light'
      ctx.clearRect(0, 0, canvas.width, canvas.height)
      if (p.grid) {
        ctx.fillStyle = p.dark ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.035)'
        for (let x = cw; x < width; x += cw) ctx.fillRect(Math.round(x * dpr), 0, 1, canvas.height)
        for (let y = ch; y < height; y += ch) ctx.fillRect(0, Math.round(y * dpr), canvas.width, 1)
      }
      const dustRGB = (p.dust ?? DUST_RGB[tone]).map((v) => v | 0).join(',')
      for (const d of dust) {
        const color = `rgba(${dustRGB},${DUST_ALPHA[tone][d.level]})`
        atlas.draw(ctx, Math.floor(d.x / cw) * cw, Math.floor(d.y / ch) * ch, d.glyph, color)
      }
      const creature = CREATURE_MAP.get(p.creature) ?? CREATURE_LIST[0]!
      const palette = p.palette2 ? driftPalette(p.palette, p.palette2, time) : p.palette
      for (const cell of frame(layout, time, creature, palette, stylers[tone])) {
        atlas.draw(ctx, cell.x, cell.y, cell.glyph, cell.color, cell.tile)
      }
    }

    const step = (dt: number) => {
      time += dt
      if (!layout) return
      const { width, height, ch } = layout
      dust = dust.map((d) => {
        const y = d.y + d.vy * dt
        const x = d.x + (d.vx + Math.sin(time * 0.3 + d.seed) * 2) * dt
        return y > height + ch ? { ...d, y: -ch, x: Math.random() * width } : { ...d, x, y }
      })
    }

    const loop = (now: number) => {
      raf = requestAnimationFrame(loop)
      if (document.hidden) {
        last = 0
        return
      }
      if (!last) last = now
      if (now - last < 1000 / FPS - 1) return
      step(Math.min(0.1, (now - last) / 1000))
      last = now
      render()
    }

    resize()
    render()
    redraw.current = () => {
      if (!running) render()
    }
    const observer = new ResizeObserver(() => {
      resize()
      render()
    })
    observer.observe(canvas)
    if (running) raf = requestAnimationFrame(loop)
    return () => {
      cancelAnimationFrame(raf)
      observer.disconnect()
      redraw.current = () => {}
    }
  }, [anchorX, anchorY, size, reduce, paused])

  return (
    <canvas
      ref={canvasRef}
      aria-hidden
      className={`pointer-events-none absolute inset-0 block h-full w-full ${className}`}
    />
  )
}
