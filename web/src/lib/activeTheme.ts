/** The theme on screen right now, tweened toward the chosen one so changes (like a new album) glide. */
import { useEffect, useSyncExternalStore } from "react";
import { native } from "../native";
import { applyTheme, mixTheme, resolveTheme, type Theme } from "./theme";

let current: Theme = resolveTheme(null);
const subs = new Set<() => void>();

function set(t: Theme) {
  current = t;
  applyTheme(t);
  subs.forEach((fn) => fn());
}

export const getTheme = () => current;

export function subscribeTheme(fn: () => void) {
  subs.add(fn);
  return () => subs.delete(fn);
}

export function useActiveTheme(): Theme {
  return useSyncExternalStore(subscribeTheme, getTheme);
}

const ease = (t: number) => 1 - Math.pow(1 - t, 3);

/** Moves the screen to `target` over `ms`, starting from wherever the last change left off. */
export function useThemeTransition(target: Theme, ms = 650) {
  useEffect(() => {
    const from = current;
    native.statusBar(target.dark);
    if (matchMedia("(prefers-reduced-motion: reduce)").matches || from === target) return set(target);
    const start = performance.now();
    let raf = requestAnimationFrame(function step(now) {
      const t = Math.min(1, (now - start) / ms);
      set(t < 1 ? mixTheme(from, target, ease(t)) : target);
      if (t < 1) raf = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(raf);
  }, [target, ms]);
}
