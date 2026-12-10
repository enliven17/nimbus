/** Typed access to `window.Native` (Kotlin Bridge) plus the event channel it pushes on. */

export type Phase = "fresh" | "installing" | "login" | "ready";
/** Provider ids come from native and the list grows, so never switch on specific ids. */
export type ProviderId = string;
export type LoginMethod = "code" | "device" | "terminal" | "none";

export interface InstallStep {
  /** Base setup steps, or a provider id while that AI's CLI installs. */
  name: "download" | "extract" | "packages" | ProviderId;
  progress: number | null;
  line: string | null;
}

export interface Provider {
  id: ProviderId;
  name: string;
  maker: string;
  installed: boolean;
  connected: boolean;
  selected: boolean;
  /** Paste a code, enter a device code, or run a command in the Terminal. */
  login?: LoginMethod;
  /** Size of a one-time download (on-device models): ask before starting it. */
  download?: string;
  /** No print mode: prompts run in the Terminal instead of the conversation sheet. */
  interactive?: boolean;
}

export interface OrbState {
  phase: Phase;
  step: InstallStep | null;
  error: string | null;
  running: boolean;
  provider?: ProviderId | null;
  providers?: Provider[];
}

export interface App {
  label: string;
  pkg: string;
  /** games, music, video, photos, social, news, travel, work, tools, system or other. */
  category?: string;
}

export type CardKindName = "event" | "travel" | "reminder" | "list" | "place" | "music" | "note" | "link";

export interface Fact {
  label: string;
  value: string;
}

export interface Card {
  id: string;
  title: string;
  subtitle?: string;
  body?: string;
  icon: string;
  time: number;
  kind?: CardKindName | string;
  /** ISO local date-time the card is about. */
  when?: string;
  url?: string;
  items?: unknown;
  facts?: unknown;
}

export interface Insets {
  top: number;
  bottom: number;
  ime?: number;
}

export interface Media {
  access: boolean;
  active: boolean;
  app?: string;
  title?: string;
  artist?: string;
  album?: string;
  duration?: number;
  position?: number;
  updated?: number;
  speed?: number;
  playing?: boolean;
  art?: string | null;
  /** Two hex colours picked from the cover, when there is one. */
  colors?: [string, string] | null;
}

export interface BatteryState {
  level: number;
  charging: boolean;
  full?: boolean;
}

export interface UsageWindow {
  /** 0 to 100. */
  percent: number;
  /** ISO time the window resets. */
  resetsAt: string;
}

export interface Usage {
  available: boolean;
  session?: UsageWindow | null;
  week?: UsageWindow | null;
  error?: string;
  /** Last good numbers re-sent after a failed refresh. */
  stale?: boolean;
}

export interface PhoneNotification {
  key: string;
  pkg: string;
  app: string;
  title: string;
  text: string;
  time: number;
  clearable: boolean;
}

export interface AudioLevels {
  bass: number;
  mid: number;
  high: number;
}

export type MediaAction = "play" | "pause" | "toggle" | "next" | "previous";

export type LoginEvent =
  | { stage: "url"; url: string; text?: string; provider: ProviderId }
  | { stage: "device"; url: string; code: string; provider: ProviderId }
  | { stage: "terminal"; command: string; provider: ProviderId }
  | { stage: "done"; provider: ProviderId }
  | { stage: "error"; text?: string; provider: ProviderId };

export type VoiceEvent =
  | { type: "listening" | "end" | "speaking" | "spoken" }
  | { type: "level"; level: number }
  | { type: "partial" | "final" | "error"; text: string };

export interface WakeState {
  enabled: boolean;
  /** The speech model is downloaded. */
  ready: boolean;
  /** Download percent while it runs. */
  progress: number | null;
  error: string | null;
  listening: boolean;
}

export interface MemoryFact {
  id: string;
  text: string;
  time: number;
}

export interface MemoryState {
  on: boolean;
  facts: MemoryFact[];
}

/** A user-made background agent: does its job on the user's AI at scheduled times and keeps its reports. */
export interface AgentReport { at: number; ok: boolean; text: string }
export interface UserAgent {
  id: string;
  name: string;
  /** A face id from lib/bots. */
  avatar: string;
  role: string;
  schedule: string;
  paused: boolean;
  running: boolean;
  unread: boolean;
  lastRun?: number;
  next: number | null;
  created: number;
  /** Newest first. */
  history: AgentReport[];
}
export interface AgentDraft { name: string; avatar: string; role: string; schedule: string }

export interface Routine {
  id: string;
  name: string;
  prompt: string;
  /** "daily HH:MM", "weekdays HH:MM", "every Nh" or "once YYYY-MM-DDTHH:MM". */
  schedule: string;
  paused: boolean;
  /** Epoch ms of the next run, null when paused or finished. */
  next: number | null;
  lastRun?: number;
  lastResult?: string;
}

export type TermEvent = { type: "data"; data: string } | { type: "exit"; code: number };

interface Bridge {
  state(): string;
  insets(): string;
  apps(): string;
  launch(pkg: string): boolean;
  appInfo(pkg: string): void;
  openUrl(url: string): void;
  install(): void;
  providers(): string;
  selectProvider(id: string): void;
  installProvider(id: string): void;
  login(id: string): void;
  loginCode(code: string): void;
  clipboard(): string;
  cancelLogin(): void;
  /** Verifies a terminal sign-in; answers with a login done or error event. Newer builds only. */
  loginCheck?(id: string): void;
  signOut(id: string): void;
  termOpen(cols: number, rows: number): void;
  termWrite(text: string): void;
  termResize(cols: number, rows: number): void;
  termClose(): void;
  canListen(): boolean;
  showKeyboard?(): void;
  listen(lang: string): void;
  stopListening(): void;
  cancelListening(): void;
  speak(text: string): void;
  stopSpeaking(): void;
  notificationAccess(): boolean;
  notifications(): string;
  openNotification(key: string): boolean;
  expandNotifications(): void;
  /** Battery saver is on. */
  powerSave?(): boolean;
  dismissNotification(key: string): boolean;
  audioStart(): boolean;
  audioStop(): void;
  usage(force: boolean): void;
  media(): string;
  mediaRefresh(): void;
  mediaAccess(): void;
  confirmAnswer?(id: string, ok: boolean): void;
  dontAsk?(): boolean;
  setDontAsk?(on: boolean): void;
  mediaControl(action: string): boolean;
  mediaSeek(ms: number): void;
  ask(prompt: string, fresh: boolean): void;
  cancel(): void;
  newChat(): void;
  cards(): string;
  removeCard(id: string): boolean;
  battery(): string;
  isDefaultLauncher(): boolean;
  makeDefaultLauncher(): void;
  haptic(kind: string): void;
  /** Newer builds: true once after the assistant gesture or "Hey Nimbus". */
  takeAssist?(): boolean;
  isAssistant?(): boolean;
  openAssistantSettings?(): void;
  wakeState?(): string;
  setWake?(on: boolean): void;
  /** Not in every build; tells Android whether status bar icons should be light. */
  statusBar?(dark: boolean): void;
  phoneControl?(): boolean;
  openPhoneControl?(): void;
  requestContacts?(): void;
  memory?(): string;
  forgetFact?(id: string): boolean;
  clearMemory?(): void;
  setMemoryOn?(on: boolean): void;
  agents?(): string;
  addAgent?(json: string): string;
  updateAgent?(id: string, json: string): string;
  removeAgent?(id: string): void;
  pauseAgent?(id: string, paused: boolean): void;
  runAgent?(id: string): void;
  agentSeen?(id: string): void;
  parseSchedule?(text: string): string;
  routines?(): string;
  /** "" when added, else what was wrong. */
  addRoutine?(name: string, prompt: string, schedule: string): string;
  removeRoutine?(id: string): boolean;
  pauseRoutine?(id: string, paused: boolean): void;
  runRoutine?(id: string): void;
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
  battery: () => parse<BatteryState>(bridge.battery()),
  launch: (pkg: string) => bridge.launch(pkg),
  appInfo: (pkg: string) => bridge.appInfo(pkg),
  openUrl: (url: string) => bridge.openUrl(url),
  install: () => bridge.install(),
  providers: () => parse<Provider[]>(bridge.providers()),
  selectProvider: (id: ProviderId) => bridge.selectProvider(id),
  installProvider: (id: ProviderId) => bridge.installProvider(id),
  login: (id: ProviderId) => bridge.login(id),
  loginCode: (code: string) => bridge.loginCode(code),
  clipboard: () => bridge.clipboard(),
  cancelLogin: () => bridge.cancelLogin(),
  loginCheck: (id: ProviderId) => bridge.loginCheck?.(id),
  signOut: (id: ProviderId) => bridge.signOut(id),
  termOpen: (cols: number, rows: number) => bridge.termOpen(cols, rows),
  termWrite: (text: string) => bridge.termWrite(text),
  termResize: (cols: number, rows: number) => bridge.termResize(cols, rows),
  termClose: () => bridge.termClose(),
  canListen: () => bridge.canListen(),
  showKeyboard: () => bridge.showKeyboard?.(),
  listen: (lang: string) => bridge.listen(lang),
  stopListening: () => bridge.stopListening(),
  cancelListening: () => bridge.cancelListening(),
  speak: (text: string) => bridge.speak(text),
  stopSpeaking: () => bridge.stopSpeaking(),
  notificationAccess: () => bridge.notificationAccess(),
  notifications: () => parse<PhoneNotification[]>(bridge.notifications()),
  openNotification: (key: string) => bridge.openNotification(key),
  expandNotifications: () => bridge.expandNotifications(),
  powerSave: () => bridge.powerSave?.() ?? false,
  dismissNotification: (key: string) => bridge.dismissNotification(key),
  audioStart: () => bridge.audioStart(),
  audioStop: () => bridge.audioStop(),
  usage: (force = false) => bridge.usage(force),
  media: () => parse<Media>(bridge.media()),
  mediaRefresh: () => bridge.mediaRefresh(),
  mediaAccess: () => bridge.mediaAccess(),
  confirmAnswer: (id: string, ok: boolean) => bridge.confirmAnswer?.(id, ok),
  dontAsk: () => bridge.dontAsk?.() ?? false,
  setDontAsk: (on: boolean) => bridge.setDontAsk?.(on),
  mediaControl: (action: MediaAction) => bridge.mediaControl(action),
  mediaSeek: (ms: number) => bridge.mediaSeek(ms),
  ask: (prompt: string, fresh: boolean) => bridge.ask(prompt, fresh),
  cancel: () => bridge.cancel(),
  newChat: () => bridge.newChat(),
  removeCard: (id: string) => bridge.removeCard(id),
  isDefaultLauncher: () => bridge.isDefaultLauncher(),
  makeDefaultLauncher: () => bridge.makeDefaultLauncher(),
  haptic: (kind: "tick" | "confirm" | "reject" | "long" = "tick") => bridge.haptic(kind),
  statusBar: (dark: boolean) => bridge.statusBar?.(dark),
  takeAssist: () => bridge.takeAssist?.() ?? false,
  isAssistant: () => bridge.isAssistant?.() ?? false,
  openAssistantSettings: () => bridge.openAssistantSettings?.(),
  wakeState: (): WakeState | null => (bridge.wakeState ? parse<WakeState>(bridge.wakeState()) : null),
  setWake: (on: boolean) => bridge.setWake?.(on),
  phoneControl: () => bridge.phoneControl?.() ?? false,
  openPhoneControl: () => bridge.openPhoneControl?.(),
  requestContacts: () => bridge.requestContacts?.(),
  memory: (): MemoryState => (bridge.memory ? parse<MemoryState>(bridge.memory()) : { on: false, facts: [] }),
  forgetFact: (id: string) => bridge.forgetFact?.(id),
  clearMemory: () => bridge.clearMemory?.(),
  setMemoryOn: (on: boolean) => bridge.setMemoryOn?.(on),
  agents: (): UserAgent[] => (bridge.agents ? parse<UserAgent[]>(bridge.agents()) : []),
  addAgent: (d: AgentDraft) => bridge.addAgent?.(JSON.stringify(d)) ?? "Not available in this build",
  updateAgent: (id: string, d: AgentDraft) => bridge.updateAgent?.(id, JSON.stringify(d)) ?? "Not available in this build",
  removeAgent: (id: string) => bridge.removeAgent?.(id),
  pauseAgent: (id: string, paused: boolean) => bridge.pauseAgent?.(id, paused),
  runAgent: (id: string) => bridge.runAgent?.(id),
  agentSeen: (id: string) => bridge.agentSeen?.(id),
  parseSchedule: (text: string) => bridge.parseSchedule?.(text) ?? "",
  routines: (): Routine[] => (bridge.routines ? parse<Routine[]>(bridge.routines()) : []),
  addRoutine: (name: string, prompt: string, schedule: string) => bridge.addRoutine?.(name, prompt, schedule) ?? "Not available in this build",
  removeRoutine: (id: string) => bridge.removeRoutine?.(id),
  pauseRoutine: (id: string, paused: boolean) => bridge.pauseRoutine?.(id, paused),
  runRoutine: (id: string) => bridge.runRoutine?.(id),
  iconUrl: (pkg: string) => (isDevice ? `/icon/${pkg}.png` : ""),
};
