import { useEffect, useRef, type MouseEvent, type PointerEvent } from "react";

interface Options {
  onTap: (keyboard: boolean) => void;
  onLong: () => void;
  /** Called when a long press is released (push to talk). */
  onLongEnd?: () => void;
  ms?: number;
}

/** Tap vs long press on one element, via pointer events so it works for touch and mouse. */
export function usePress({ onTap, onLong, onLongEnd, ms = 450 }: Options) {
  const timer = useRef<ReturnType<typeof setTimeout>>();
  const long = useRef(false);
  const down = useRef<{ id: number; x: number; y: number }>();
  const suppressClick = useRef(false);

  const clear = () => clearTimeout(timer.current);
  useEffect(() => {
    return () => clearTimeout(timer.current);
  }, []);
  const end = (cancelled: boolean) => {
    if (!down.current) return;
    down.current = undefined;
    clear();
    suppressClick.current = cancelled || long.current;
    if (long.current) onLongEnd?.();
  };

  return {
    onPointerDown: (e: PointerEvent) => {
      if (!e.isPrimary || e.button !== 0) return;
      down.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
      long.current = false;
      suppressClick.current = false;
      timer.current = setTimeout(() => {
        long.current = true;
        onLong();
      }, ms);
    },
    onPointerMove: (e: PointerEvent) => {
      const start = down.current;
      if (start?.id === e.pointerId && Math.hypot(e.clientX - start.x, e.clientY - start.y) > 10) end(true);
    },
    onPointerUp: (e: PointerEvent) => { if (down.current?.id === e.pointerId) end(false); },
    onPointerCancel: () => end(true),
    onPointerLeave: () => end(true),
    onContextMenu: (e: { preventDefault: () => void }) => e.preventDefault(),
    onClick: (e: MouseEvent) => {
      if (e.detail === 0 || !suppressClick.current) onTap(e.detail === 0);
    },
  };
}
