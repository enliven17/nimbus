/** Live phone data pushed by native, each kept in one shared store so many widgets cost one listener. */
import { useEffect, useSyncExternalStore } from "react";
import { native, on, type AudioLevels, type Media, type MemoryState, type PhoneNotification, type Routine, type Usage } from "../native";

function store<T>(initial: () => T) {
  let value: T | undefined;
  const subs = new Set<() => void>();
  return {
    get: () => (value === undefined ? (value = initial()) : value),
    set: (next: T) => {
      value = next;
      subs.forEach((fn) => fn());
    },
    subscribe: (fn: () => void) => {
      subs.add(fn);
      return () => subs.delete(fn);
    },
  };
}

const safe = <T,>(fn: () => T, fallback: T): T => {
  try {
    return fn();
  } catch {
    return fallback;
  }
};

/** The media snapshot plus the local time it arrived (for position extrapolation). */
export const mediaStore = store<{ m: Media; at: number }>(() => ({ m: safe(native.media, { access: false, active: false }), at: Date.now() }));
on("media", (m: Media) => mediaStore.set({ m, at: Date.now() }));

export function useMedia() {
  useEffect(() => { native.mediaRefresh(); }, []);
  return useSyncExternalStore(mediaStore.subscribe, mediaStore.get);
}

const notifStore = store<{ access: boolean; list: PhoneNotification[] }>(() => readNotifs());
function readNotifs() {
  const access = safe(native.notificationAccess, false);
  return { access, list: access ? safe(native.notifications, []) : [] };
}
on("notifications", (list: PhoneNotification[]) => notifStore.set({ access: true, list }));
on("resume", () => notifStore.set(readNotifs()));
// Granting access in settings first shows up as a media event
on("media", (m: Media) => m.access !== notifStore.get().access && notifStore.set(readNotifs()));

export function useNotifications() {
  return useSyncExternalStore(notifStore.subscribe, notifStore.get);
}

/** `at`: when the numbers were last fresh, for "updated 12m ago" on stale data. */
const usageStore = store<{ u: Usage; at: number } | null>(() => null);
// A failed refresh never hides numbers we already have
on("usage", (u: Usage) => {
  const prev = usageStore.get();
  if (!u.available && prev?.u.available) return;
  usageStore.set({ u, at: u.stale && prev ? prev.at : Date.now() });
});

const AUTO_MS = 5 * 60_000;
let lastAuto = 0;
/** Mount, resume and the timer share this, so automatic refreshes stay at most one per 5 minutes (the endpoint rate limits). */
export function refreshUsage(force = false) {
  if (!force && Date.now() - lastAuto < AUTO_MS) return;
  if (!force) lastAuto = Date.now();
  native.usage(force);
}

export function useUsageData() {
  return useSyncExternalStore(usageStore.subscribe, usageStore.get);
}

/** Latest music loudness, read by animation loops on their own schedule (no React renders). */
export const audioLevels: { current: AudioLevels } = { current: { bass: 0, mid: 0, high: 0 } };
on("audio", (a: AudioLevels) => {
  audioLevels.current = a;
});

/** Phone control (the accessibility service): rechecked on return from system settings. */
const controlStore = store<boolean>(() => safe(native.phoneControl, false));
const controlNeeded = store(() => false);
on("resume", () => {
  const enabled = safe(native.phoneControl, false);
  controlStore.set(enabled);
  if (enabled) controlNeeded.set(false);
});
on("control", () => controlNeeded.set(true));
// A tool needed contacts: ask right away, the user is usually looking at Nimbus
on("permission", (p: { name?: string }) => p.name === "contacts" && native.requestContacts());

export function usePhoneControl() {
  return useSyncExternalStore(controlStore.subscribe, controlStore.get);
}

export function usePhoneControlNeeded() {
  return useSyncExternalStore(controlNeeded.subscribe, controlNeeded.get);
}

export const dismissPhoneControlRequest = () => controlNeeded.set(false);

const memoryStore = store<MemoryState>(() => safe(native.memory, { on: false, facts: [] }));
on("memory", (m: MemoryState) => memoryStore.set(m));

export function useMemory() {
  return useSyncExternalStore(memoryStore.subscribe, memoryStore.get);
}

const routineStore = store<Routine[]>(() => safe(native.routines, []));
on("routines", (r: Routine[]) => routineStore.set(r));
// Next run times move as time passes
on("resume", () => routineStore.set(safe(native.routines, [])));

export function useRoutines() {
  return useSyncExternalStore(routineStore.subscribe, routineStore.get);
}
