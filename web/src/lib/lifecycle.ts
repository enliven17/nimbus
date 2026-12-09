/** Whether the launcher is out of sight (behind another app or hidden), mirrored as `html.paused`. */
import { useSyncExternalStore } from "react";
import { on } from "../native";

let behind = false;
let paused = false;
const subs = new Set<() => void>();

function update() {
  const next = behind || document.hidden;
  if (next === paused) return;
  paused = next;
  // CSS stops every keyframe animation from this one class
  document.documentElement.classList.toggle("paused", paused);
  subs.forEach((fn) => fn());
}

on("pause", () => {
  behind = true;
  update();
});
on("resume", () => {
  behind = false;
  update();
});
document.addEventListener("visibilitychange", update);
update();

const subscribe = (fn: () => void) => {
  subs.add(fn);
  return () => subs.delete(fn);
};

export function usePaused(): boolean {
  return useSyncExternalStore(subscribe, () => paused);
}
