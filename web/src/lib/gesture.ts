/** Swipe direction from a pointer down/up pair, or null when it is a tap, a diagonal, or an edge (Android back) swipe. */
export type Swipe = "up" | "down" | "left" | "right";

export const EDGE = 24;
const MIN = 60;
/** The main axis must be this many times longer than the other one. */
const RATIO = 1.7;

export function classifySwipe(start: { x: number; y: number }, end: { x: number; y: number }, width: number): Swipe | null {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const ax = Math.abs(dx);
  const ay = Math.abs(dy);
  if (ax >= MIN && ax >= ay * RATIO) {
    // the system back gesture lives in the outer edges
    if (start.x < EDGE || start.x > width - EDGE) return null;
    return dx > 0 ? "right" : "left";
  }
  if (ay >= MIN && ay >= ax * RATIO) return dy > 0 ? "down" : "up";
  return null;
}

/** True when the touch began inside something that scrolls sideways, which owns horizontal swipes. */
export function inHorizontalScroller(target: EventTarget | null): boolean {
  let el = target instanceof Element ? target : null;
  while (el) {
    if (el instanceof HTMLElement && el.scrollWidth > el.clientWidth + 1 && /(auto|scroll)/.test(getComputedStyle(el).overflowX)) return true;
    el = el.parentElement;
  }
  return false;
}

export function inVerticalScroller(target: EventTarget | null): boolean {
  let el = target instanceof HTMLElement ? target : null;
  while (el) {
    if (el.scrollHeight > el.clientHeight + 1 && /(auto|scroll)/.test(getComputedStyle(el).overflowY)) return true;
    el = el.parentElement;
  }
  return false;
}

export function shouldSettleDrawerOpen(open: boolean, distance: number, velocity: number, width: number): boolean {
  if (Math.abs(velocity) > 600) return velocity > 0;
  const threshold = Math.min(width * 0.25, 120);
  return open ? distance > -threshold : distance >= threshold;
}
