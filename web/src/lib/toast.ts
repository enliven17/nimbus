/** One short message at a time, shown by <Toaster />. */
import { useSyncExternalStore } from "react";

let current: { id: number; text: string } | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;
const subs = new Set<() => void>();
const notify = () => subs.forEach((fn) => fn());

export function toast(text: string, ms = 2600) {
  current = { id: Date.now(), text };
  clearTimeout(timer);
  timer = setTimeout(() => {
    current = null;
    notify();
  }, ms);
  notify();
}

const subscribe = (fn: () => void) => {
  subs.add(fn);
  return () => subs.delete(fn);
};

export function useToast() {
  return useSyncExternalStore(subscribe, () => current);
}
