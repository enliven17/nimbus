import { animate, useMotionValue, useTransform } from "motion/react";
import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { EDGE, inHorizontalScroller, shouldSettleDrawerOpen } from "../../lib/gesture";

type DrawerMode = "touch" | "keyboard" | null;
type Drag = {
  id: number;
  x: number;
  y: number;
  width: number;
  open: boolean;
  origin: number | null;
  lastX: number;
  lastTime: number;
  velocity: number;
};

/** The pane and the finger share one position, including when a spring is interrupted. */
export function useDrawerMotion(root: RefObject<HTMLDivElement>, mode: DrawerMode, blocked: boolean, reduce: boolean, setMode: (mode: DrawerMode) => void) {
  const progress = useMotionValue(-100);
  const x = useTransform(progress, (v) => `${v}%`);
  const [visible, setVisible] = useState(false);
  const movement = useRef<ReturnType<typeof animate>>();
  const releaseVelocity = useRef<number>();
  const immediate = useRef(false);
  const current = useRef({ mode, blocked, reduce, setMode });
  current.current = { mode, blocked, reduce, setMode };

  const settle = (open: boolean, instant: boolean, velocity?: number) => {
    movement.current?.stop();
    const end = open ? 0 : -100;
    if (instant || progress.get() === end) {
      progress.jump(end);
      setVisible(open);
      return;
    }
    setVisible(true);
    movement.current = animate(progress, end, {
      ...(velocity === undefined
        ? { duration: open ? 0.18 : 0.15, ease: [0.23, 1, 0.32, 1] as const }
        : { type: "spring" as const, stiffness: 380, damping: 38, velocity }),
      onComplete: () => setVisible(open),
    });
  };
  const settleRef = useRef(settle);
  settleRef.current = settle;

  useLayoutEffect(() => {
    const velocity = releaseVelocity.current;
    releaseVelocity.current = undefined;
    const keyboard = mode === "keyboard" || (!mode && immediate.current && velocity === undefined);
    immediate.current = mode === "keyboard";
    settleRef.current(!!mode, reduce || keyboard, velocity);
  }, [mode, reduce]);

  useEffect(() => {
    const el = root.current;
    if (!el) return;
    let drag: Drag | undefined;

    function start(e: TouchEvent) {
      const state = current.current;
      const target = e.target instanceof Element ? e.target : null;
      if (!target || state.blocked || e.touches.length !== 1) {
        finish(e, true);
        return;
      }
      const touch = e.touches[0];
      const width = el!.clientWidth;
      const open = !!state.mode;
      if (touch.clientX < EDGE || touch.clientX > width - EDGE || target.closest("input,textarea,select,[data-own-swipe]")) return;
      if (open) {
        if (!target.closest("[data-drawer-swipe]")) return;
        const pager = target.closest("[data-drawer-pager]");
        if (pager && Math.abs(pager.scrollLeft) > 1) return;
      } else if (!target.closest("[data-home-swipe]") || inHorizontalScroller(target)) return;

      drag = {
        id: touch.identifier, x: touch.clientX, y: touch.clientY, width, open,
        origin: null, lastX: touch.clientX, lastTime: e.timeStamp, velocity: 0,
      };
    }

    function move(e: TouchEvent) {
      if (!drag) return;
      if (current.current.blocked || e.touches.length !== 1) {
        finish(e, true);
        return;
      }
      const touch = e.touches[0];
      const dx = touch.clientX - drag.x;
      const dy = touch.clientY - drag.y;
      if (drag.origin === null) {
        if (Math.hypot(dx, dy) < 6) return;
        if (Math.abs(dx) < Math.abs(dy) * 1.5 || (drag.open ? dx > 0 : dx < 0)) {
          drag = undefined;
          return;
        }
        movement.current?.stop();
        drag.origin = progress.get();
        if (!current.current.reduce) setVisible(true);
      }
      if (e.cancelable) e.preventDefault();
      const dt = e.timeStamp - drag.lastTime;
      if (dt > 0) drag.velocity = ((touch.clientX - drag.lastX) / dt) * 1000;
      drag.lastX = touch.clientX;
      drag.lastTime = e.timeStamp;
      if (!current.current.reduce) progress.set(Math.max(-100, Math.min(0, drag.origin + dx * 100 / drag.width)));
    }

    function finish(e: TouchEvent, cancelled = false) {
      if (!drag) return;
      const touch = Array.from(e.changedTouches).find((t) => t.identifier === drag?.id);
      if (!touch && !cancelled) return;
      const end = drag;
      drag = undefined;
      if (end.origin === null) return;
      if (e.cancelable) e.preventDefault();
      const state = current.current;
      const velocity = cancelled || e.timeStamp - end.lastTime > 85 ? 0 : end.velocity;
      const distance = (touch?.clientX ?? end.lastX) - end.x;
      const open = cancelled ? !!state.mode : shouldSettleDrawerOpen(end.open, distance, velocity, end.width);
      const percentVelocity = velocity * 100 / end.width;
      if (open === !!state.mode) settleRef.current(open, state.reduce, percentVelocity);
      else {
        releaseVelocity.current = percentVelocity;
        state.setMode(open ? "touch" : null);
      }
    }

    const end = (e: TouchEvent) => finish(e);
    const cancel = (e: TouchEvent) => finish(e, true);
    el.addEventListener("touchstart", start, { passive: false });
    el.addEventListener("touchmove", move, { passive: false });
    el.addEventListener("touchend", end, { passive: false });
    el.addEventListener("touchcancel", cancel);
    return () => {
      el.removeEventListener("touchstart", start);
      el.removeEventListener("touchmove", move);
      el.removeEventListener("touchend", end);
      el.removeEventListener("touchcancel", cancel);
      movement.current?.stop();
    };
  }, [root, progress]);

  return { x, visible: visible || !!mode };
}
