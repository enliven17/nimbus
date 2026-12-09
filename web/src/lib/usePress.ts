import { useRef } from "react";

interface Options {
  onTap: () => void;
  onLong: () => void;
  /** Called when a long press is released (push to talk). */
  onLongEnd?: () => void;
  ms?: number;
}

/** Tap vs long press on one element, via pointer events so it works for touch and mouse. */
export function usePress({ onTap, onLong, onLongEnd, ms = 450 }: Options) {
  const timer = useRef<ReturnType<typeof setTimeout>>();
  const long = useRef(false);
  const down = useRef(false);

  const clear = () => clearTimeout(timer.current);
  const end = (cancelled: boolean) => {
    if (!down.current) return;
    down.current = false;
    clear();
    if (long.current) onLongEnd?.();
    else if (!cancelled) onTap();
  };

  return {
    onPointerDown: () => {
      down.current = true;
      long.current = false;
      timer.current = setTimeout(() => {
        long.current = true;
        onLong();
      }, ms);
    },
    onPointerUp: () => end(false),
    onPointerCancel: () => end(true),
    onPointerLeave: () => down.current && long.current && end(true),
    onContextMenu: (e: { preventDefault: () => void }) => e.preventDefault(),
    // keyboard users get the tap action
    onKeyDown: (e: { key: string; preventDefault: () => void }) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        onTap();
      }
    },
  };
}
