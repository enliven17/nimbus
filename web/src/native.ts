/** Typed access to `window.Native` (Kotlin Bridge) plus the event channel it pushes on. */

export type Phase = "fresh" | "installing" | "login" | "ready";

export interface InstallStep {
  name: "download" | "extract" | "packages" | "claude";
  progress: number | null;
  line: string | null;
}

export interface OrbState {
  phase: Phase;
  step: InstallStep | null;
  error: string | null;
  running: boolean;
}

export interface App {
  label: string;
  pkg: string;
}

export interface Card {
  id: string;
  title: string;
  subtitle: string;
  body: string;
  icon: string;
  time: number;
}

export interface Insets {
  top: number;
  bottom: number;
  ime?: number;
}

interface Bridge {
  state(): string;
  insets(): string;
  apps(): string;
  launch(pkg: string): boolean;
  appInfo(pkg: string): void;
  openUrl(url: string): void;
  install(): void;
  login(): void;
  loginCode(code: string): void;
  clipboard(): string;
  cancelLogin(): void;
  signOut(): void;
  ask(prompt: string, fresh: boolean): void;
  cancel(): void;
  newChat(): void;
  cards(): string;
  removeCard(id: string): boolean;
  battery(): string;
  isDefaultLauncher(): boolean;
  makeDefaultLauncher(): void;
  haptic(kind: string): void;
}

declare global {
  interface Window {
    Native?: Bridge;
    __orb?: (type: string, payload: unknown) => void;
  }
}

type Listener = (payload: any) => void;
const listeners = new Map<string, Set<Listener>>();

window.__orb = (type, payload) => {
  listeners.get(type)?.forEach((fn) => fn(payload));
};

export function on(type: string, fn: Listener): () => void {
  if (!listeners.has(type)) listeners.set(type, new Set());
  listeners.get(type)!.add(fn);
  return () => listeners.get(type)?.delete(fn);
}

export const isDevice = typeof window.Native !== "undefined";
const bridge: Bridge = window.Native ?? (await import("./mock")).mockBridge;

const parse = <T,>(s: string): T => JSON.parse(s) as T;

export const native = {
  state: () => parse<OrbState>(bridge.state()),
  insets: () => parse<Insets>(bridge.insets()),
  apps: () => parse<App[]>(bridge.apps()),
  cards: () => parse<Card[]>(bridge.cards()),
  battery: () => parse<{ level: number; charging: boolean }>(bridge.battery()),
  launch: (pkg: string) => bridge.launch(pkg),
  appInfo: (pkg: string) => bridge.appInfo(pkg),
  openUrl: (url: string) => bridge.openUrl(url),
  install: () => bridge.install(),
  login: () => bridge.login(),
  loginCode: (code: string) => bridge.loginCode(code),
  clipboard: () => bridge.clipboard(),
  cancelLogin: () => bridge.cancelLogin(),
  signOut: () => bridge.signOut(),
  ask: (prompt: string, fresh: boolean) => bridge.ask(prompt, fresh),
  cancel: () => bridge.cancel(),
  newChat: () => bridge.newChat(),
  removeCard: (id: string) => bridge.removeCard(id),
  isDefaultLauncher: () => bridge.isDefaultLauncher(),
  makeDefaultLauncher: () => bridge.makeDefaultLauncher(),
  haptic: (kind: "tick" | "confirm" | "reject" | "long" = "tick") => bridge.haptic(kind),
  iconUrl: (pkg: string) => (isDevice ? `/icon/${pkg}.png` : ""),
};
