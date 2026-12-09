/**
 * Whether anything should move. `paused`: launcher behind another app or hidden (mirrored as `html.paused`).
 * `covered`: a full screen layer hides home. `powerSave`: the phone's battery saver is on.
 */
import { useSyncExternalStore } from "react";
import { native, on } from "../native";

let behind = false;
let paused = false;
let covered = false;
let powerSave = false;
const subs = new Set<() => void>();
const notify = () => subs.forEach((fn) => fn());

function readPowerSave() {
  try {
    return native.powerSave();
  } catch {
    return false;
  }
}

function update() {
  const next = behind || document.hidden;
  const save = readPowerSave();
  if (next === paused && save === powerSave) return;
  paused = next;
  powerSave = save;
  // CSS stops every keyframe animation from these classes
  document.documentElement.classList.toggle("paused", paused);
  document.documentElement.classList.toggle("power-save", powerSave);
  notify();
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

export function setCovered(v: boolean) {
  if (v === covered) return;
  covered = v;
  notify();
}

/** Animation loops call this each frame: nothing on screen should change when it returns true. */
export const isStill = () => paused || covered || powerSave;
export const isPowerSave = () => powerSave;

export const subscribeLifecycle = (fn: () => void) => {
  subs.add(fn);
  return () => subs.delete(fn);
};

export function usePaused(): boolean {
  return useSyncExternalStore(subscribeLifecycle, () => paused);
}

export function usePowerSave(): boolean {
  return useSyncExternalStore(subscribeLifecycle, () => powerSave);
}

/** True while home cannot be seen (behind another app, or under a sheet) or battery saver is on. */
export function useStill(): boolean {
  return useSyncExternalStore(subscribeLifecycle, isStill);
}
