// Sprite cache for glyph cells. Every distinct (glyph, colour, tile) is painted once into an
// offscreen canvas, then blitted with drawImage; per-cell fillText with changing fillStyle
// is the bottleneck in Android WebView.

const COLS = 32
const ROWS = 40

export type Atlas = {
  draw(target: CanvasRenderingContext2D, x: number, y: number, glyph: string, color: string, tile?: string): void
}

export function createAtlas(cw: number, ch: number, dpr: number, font: string): Atlas | null {
  const sw = Math.ceil(cw * dpr)
  const sh = Math.ceil(ch * dpr)
  const canvas = document.createElement('canvas')
  canvas.width = sw * COLS
  canvas.height = sh * ROWS
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  ctx.font = font
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  const slots = new Map<string, number>()

  const paint = (slot: number, glyph: string, color: string, tile?: string) => {
    ctx.setTransform(dpr, 0, 0, dpr, (slot % COLS) * sw, Math.floor(slot / COLS) * sh)
    ctx.clearRect(0, 0, sw / dpr, sh / dpr)
    if (tile) {
      ctx.fillStyle = tile
      ctx.fillRect(1, 1, cw - 2, ch - 2)
    }
    ctx.fillStyle = color
    ctx.fillText(glyph, cw / 2, ch / 2 + 0.5)
  }

  return {
    draw(target, x, y, glyph, color, tile) {
      const key = `${glyph}${color}${tile ?? ''}`
      let slot = slots.get(key)
      if (slot === undefined) {
        // Full (palette drift or theme changes left stale sprites): start over.
        if (slots.size >= COLS * ROWS) slots.clear()
        slot = slots.size
        slots.set(key, slot)
        paint(slot, glyph, color, tile)
      }
      const sx = (slot % COLS) * sw
      const sy = Math.floor(slot / COLS) * sh
      target.drawImage(canvas, sx, sy, sw, sh, Math.round(x * dpr), Math.round(y * dpr), sw, sh)
    },
  }
}
