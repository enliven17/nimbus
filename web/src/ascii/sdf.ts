// 2D signed-distance helpers shared by the creatures. Negative = inside.

export const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v)
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t
export const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2)
/** 0 -> 1 -> 0 over [start, start + length], else 0. */
export const pulse = (x: number, start: number, length: number) =>
  x > start && x < start + length ? Math.sin(((x - start) / length) * Math.PI) : 0

export function ellipse(u: number, v: number, cx: number, cy: number, rx: number, ry: number) {
  return (Math.hypot((u - cx) / rx, (v - cy) / ry) - 1) * Math.min(rx, ry)
}

export function capsule(u: number, v: number, ax: number, ay: number, bx: number, by: number) {
  const px = u - ax
  const py = v - ay
  const dx = bx - ax
  const dy = by - ay
  const h = clamp((px * dx + py * dy) / (dx * dx + dy * dy || 1), 0, 1)
  return { d: Math.hypot(px - dx * h, py - dy * h), h }
}

export function smin(a: number, b: number, k: number) {
  const h = clamp(0.5 + (0.5 * (b - a)) / k, 0, 1)
  return lerp(b, a, h) - k * h * (1 - h)
}

/** Rotates (u, v) by angle a around (cx, cy). Pass -angle to sample a shape rotated by +angle. */
export function rotate(u: number, v: number, cx: number, cy: number, a: number): [number, number] {
  const c = Math.cos(a)
  const s = Math.sin(a)
  const x = u - cx
  const y = v - cy
  return [cx + x * c - y * s, cy + x * s + y * c]
}

export function triangle(
  u: number, v: number,
  ax: number, ay: number, bx: number, by: number, cx: number, cy: number,
) {
  const edge = (px: number, py: number, ex: number, ey: number) => {
    const h = clamp((px * ex + py * ey) / (ex * ex + ey * ey), 0, 1)
    return (px - ex * h) ** 2 + (py - ey * h) ** 2
  }
  const e0x = bx - ax, e0y = by - ay, e1x = cx - bx, e1y = cy - by, e2x = ax - cx, e2y = ay - cy
  const v0x = u - ax, v0y = v - ay, v1x = u - bx, v1y = v - by, v2x = u - cx, v2y = v - cy
  const s = Math.sign(e0x * e2y - e0y * e2x)
  const d = Math.min(edge(v0x, v0y, e0x, e0y), edge(v1x, v1y, e1x, e1y), edge(v2x, v2y, e2x, e2y))
  const inside =
    s * (v0x * e0y - v0y * e0x) > 0 && s * (v1x * e1y - v1y * e1x) > 0 && s * (v2x * e2y - v2y * e2x) > 0
  return inside ? -Math.sqrt(d) : Math.sqrt(d)
}

export type Joint = { x: number; y: number; r: number }

/** Distance to a tapered chain of capsules. */
export function chain(u: number, v: number, joints: readonly Joint[], k = 0.05) {
  // Not Infinity: smin would compute Infinity * 0 = NaN.
  let d = 1e9
  for (let i = 0; i < joints.length - 1; i++) {
    const a = joints[i]!
    const b = joints[i + 1]!
    const seg = capsule(u, v, a.x, a.y, b.x, b.y)
    d = smin(d, seg.d - lerp(a.r, b.r, seg.h), k)
  }
  return d
}

/** Solid body fill with a soft outer glow so thin parts still light a cell. */
export function shade(d: number, glow = 0.3) {
  return d < 0
    ? { k: 0.5 + 0.3 * Math.exp(d * 12), w: 0.06 + 0.12 * Math.exp(d * 16) }
    : { k: glow * Math.exp(-d * 25), w: 0 }
}
