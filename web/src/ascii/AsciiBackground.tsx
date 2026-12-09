import { useEffect, useRef, useState } from 'react'
import { createAtlas, type Atlas } from './atlas'
import { CREATURE_MAP, CREATURE_LIST } from './creatures'
import { createStyler, driftPalette, frame, type Layout, type Palette, type RGB } from './engine'
import { readAudio, stimulusFrom } from './field'
import { trackPointer, type PointerState } from './pointer'
import { drawAmbient, drawMotes, drawTrail, makeMotes, stepMotes, type Mote, type SceneState, type Tone } from './scene'

const FONT_STACK = '"Roboto Mono", ui-monospace, monospace'
const DUST_RGB: Record<Tone, RGB> = { dark: [150, 172, 205], light: [80, 92, 115] }
const REDUCED_MOTION = '(prefers-reduced-motion: reduce)'
const FPS = 30
const SLEEP_AFTER = 3
/** Backing pixels per CSS pixel: the glyphs stay crisp enough at 1.5 and cost about half of 2x. */
const MAX_DPR = 1.5

/** Animates while touched, moving with music, or for 3 s after a change; then holds a still frame with no loop at all. */
export function asleep(sinceActive: number) {
  return sinceActive >= SLEEP_AFTER
}
const START_TIME = 4
const PARALLAX_PX = 14

export type AudioLevels = { bass: number; mid: number; high: number }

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
  /** Taps send shockwaves, drags leave a trail, touching the creature startles it. Default true. */
  interactive?: boolean
  /** Live music levels (0..1), read every frame without re-rendering. All zero looks like silence. */
  audio?: { current: AudioLevels }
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

/** Attack instantly, release smoothly; snaps to exactly 0 so silence matches no audio. */
const follow = (prev: number, next: number, dt: number, release: number) => {
  const v = Math.max(next, prev * Math.exp(-dt * release))
  return v < 1e-3 ? 0 : v
}

const NO_POINTER: PointerState = { ripples: [], trail: [], touch: null, pointer: null }

/**
 * Full-bleed animated ASCII creature over an ambient current, light shafts and parallax
 * dust; reacts to touch and music. 30 fps cap while awake, a still frame when idle, hidden
 * or reduced motion.
 */
export default function AsciiBackground(props: AsciiBackgroundProps) {
  const { anchorX = 0.5, anchorY = 0.36, size = 0.18, paused = false, interactive = true, className = '' } = props
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const live = useRef(props)
  const redraw = useRef(() => {})
  const reduce = useReducedMotion()

  // Theme and audio props are read live by the loop, so changing them never restarts it.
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
    let flow = START_TIME
    let level = { bass: 0, mid: 0, high: 0 }
    let parallax: [number, number] = [0, 0]
    let motes: Mote[] = []
    let layout: Layout | null = null
    let atlas: Atlas | null = null
    let dpr = 1
    let raf = 0
    let last = 0
    let activeAt = 0

    const creature = () => CREATURE_MAP.get(live.current.creature) ?? CREATURE_LIST[0]!
    const pointer =
      running && interactive ? trackPointer(canvas, () => (layout ? { layout, creature: creature(), time } : null)) : null
    const touches = () => pointer?.state ?? NO_POINTER

    const resize = () => {
      const rect = canvas.getBoundingClientRect()
      const width = Math.max(1, Math.round(rect.width))
      const height = Math.max(1, Math.round(rect.height))
      dpr = Math.min(MAX_DPR, window.devicePixelRatio || 1)
      canvas.width = Math.round(width * dpr)
      canvas.height = Math.round(height * dpr)
      const cw = width < 600 ? 8 : width < 1100 ? 9 : 10
      const ch = Math.round(cw * 1.5)
      layout = { width, height, cw, ch, anchorX, anchorY, scale: Math.min(width * size, height * 0.3) }
      atlas = createAtlas(cw, ch, dpr, `500 ${Math.round(ch * 0.74)}px ${FONT_STACK}`)
      motes = makeMotes(width, height, cw, ch)
    }

    const drawGrid = (dark: boolean | undefined) => {
      if (!layout) return
      const { width, height, cw, ch } = layout
      ctx.fillStyle = dark ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.035)'
      for (let x = cw; x < width; x += cw) ctx.fillRect(Math.round(x * dpr), 0, 1, canvas.height)
      for (let y = ch; y < height; y += ch) ctx.fillRect(0, Math.round(y * dpr), canvas.width, 1)
    }

    const render = () => {
      if (!layout || !atlas) return
      const p = live.current
      const tone: Tone = p.dark ? 'dark' : 'light'
      const t = touches()
      const scene: SceneState = { layout, time, flow, ...level, ripples: t.ripples, trail: t.trail, parallax }
      const palette = p.palette2 ? driftPalette(p.palette, p.palette2, time) : p.palette
      // The creature is the nearest layer but moves least, so it reads as anchored.
      const shifted = { ...layout, anchorX: layout.anchorX + (parallax[0] * 0.3) / layout.width }
      const cells = frame(shifted, time, creature(), palette, stylers[tone], {
        bass: level.bass,
        high: level.high,
        ripples: t.ripples,
        stimulus: stimulusFrom(t.touch, time),
      })
      const cols = Math.ceil(layout.width / layout.cw)
      const occupied = new Uint8Array(cols * Math.ceil(layout.height / layout.ch))
      for (const c of cells) occupied[(c.y / layout.ch) * cols + c.x / layout.cw] = 1

      const dust = p.dust ?? DUST_RGB[tone]
      ctx.clearRect(0, 0, canvas.width, canvas.height)
      if (p.grid) drawGrid(p.dark)
      drawAmbient(ctx, atlas, scene, occupied, tone, dust, palette.b)
      drawMotes(ctx, atlas, scene, motes, tone, dust)
      drawTrail(ctx, atlas, scene, tone, palette.b)
      for (const c of cells) atlas.draw(ctx, c.x, c.y, c.glyph, c.color, c.tile)
    }

    const step = (dt: number) => {
      const audio = readAudio(live.current.audio?.current)
      level = {
        bass: follow(level.bass, audio.bass, dt, 5),
        mid: follow(level.mid, audio.mid, dt, 3),
        high: follow(level.high, audio.high, dt, 8),
      }
      time += dt
      flow += dt * (1 + 2.5 * level.mid)
      pointer?.prune(time)
      if (!layout) return
      const at = touches().pointer
      const target: [number, number] = at
        ? [(-(at[0] / layout.width - 0.5) * 2) * PARALLAX_PX, (-(at[1] / layout.height - 0.5) * 2) * PARALLAX_PX * 0.6]
        : [0, 0]
      const ease = Math.min(1, dt * 3)
      parallax = [parallax[0] + (target[0] - parallax[0]) * ease, parallax[1] + (target[1] - parallax[1]) * ease]
      motes = stepMotes(motes, { layout, time, flow, ...level, ripples: [], trail: [], parallax }, dt)
    }

    const loop = (now: number) => {
      raf = 0
      if (document.hidden) return
      const t = touches()
      const playing = !!live.current.audio || level.bass + level.mid + level.high > 0.03
      if (t.pointer || t.ripples.length || t.trail.length || playing) activeAt = time
      if (asleep(time - activeAt)) return render()
      raf = requestAnimationFrame(loop)
      if (!last) last = now
      if (now - last < 1000 / FPS - 1) return
      step(Math.min(0.1, (now - last) / 1000))
      last = now
      render()
    }

    /** Any pointer, audio, resize or theme change: animate again for a while, or redraw once when not animating. */
    const wake = () => {
      if (!running) return render()
      activeAt = time
      if (raf || document.hidden) return
      last = 0
      raf = requestAnimationFrame(loop)
    }

    resize()
    render()
    redraw.current = wake
    const observer = new ResizeObserver(() => {
      resize()
      wake()
    })
    observer.observe(canvas)
    const opts = { passive: true } as const
    if (running) {
      window.addEventListener('pointerdown', wake, opts)
      window.addEventListener('pointermove', wake, opts)
      document.addEventListener('visibilitychange', wake)
      wake()
    }
    return () => {
      cancelAnimationFrame(raf)
      observer.disconnect()
      pointer?.dispose()
      window.removeEventListener('pointerdown', wake)
      window.removeEventListener('pointermove', wake)
      document.removeEventListener('visibilitychange', wake)
      redraw.current = () => {}
    }
  }, [anchorX, anchorY, size, reduce, paused, interactive])

  return (
    <canvas
      ref={canvasRef}
      aria-hidden
      className={`pointer-events-none absolute inset-0 block h-full w-full ${className}`}
    />
  )
}
