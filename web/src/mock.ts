/** Stand-in for the Kotlin bridge when the page runs in a desktop browser (vite dev).
 *  Query params: ?phase=fresh|login|ready, ?media=off|none */
import type { Card, Media, OrbState, PhoneNotification, Provider } from "./native";
import { sampleApps, sampleCards, sampleMedia, sampleNotifications, sampleProviders } from "./mockData";

const emit = (type: string, payload: unknown) => setTimeout(() => window.__orb?.(type, payload), 0);
const later = (ms: number, fn: () => void) => setTimeout(fn, ms);
const params = new URLSearchParams(location.search);

const phase = (params.get("phase") ?? "ready") as OrbState["phase"];
let providers: Provider[] = sampleProviders().map((p) => (phase === "ready" ? p : { ...p, installed: false, connected: false, selected: false }));
let state: OrbState = { phase, step: null, error: null, running: false };
let cards: Card[] = sampleCards();
let media: Media = params.get("media") === "off" ? { access: false, active: false } : params.get("media") === "none" ? { access: true, active: false } : sampleMedia();
let mediaAt = Date.now();
let pendingLogin: string | null = null;
let audioTimer = 0;
let notifs: PhoneNotification[] = sampleNotifications();

const manyApps = (n: number) => [...sampleApps, ...Array.from({ length: Math.max(0, n - sampleApps.length) }, (_, i) => ({ label: `App ${i + 1}`, pkg: `com.example.extra${i}` }))];

const fullState = (): OrbState => ({ ...state, provider: providers.find((p) => p.selected)?.id ?? null, providers });

function setState(next: Partial<OrbState>) {
  state = { ...state, ...next };
  emit("state", fullState());
}

function setProviders(fn: (p: Provider) => Provider) {
  providers = providers.map(fn);
  const active = providers.find((p) => p.selected);
  setState({ phase: state.phase === "installing" ? "installing" : active?.connected ? "ready" : "login" });
}

const select = (id: string) => setProviders((p) => ({ ...p, selected: p.id === id }));

function finishLogin(id: string) {
  setProviders((p) => (p.id === id ? { ...p, connected: true } : p));
  emit("login", { stage: "done", provider: id });
}

function pushMedia(next: Partial<Media>) {
  // fold elapsed play time into position so the snapshot stays honest
  const elapsed = media.playing ? Date.now() - mediaAt : 0;
  media = { ...media, position: Math.min((media.position ?? 0) + elapsed, media.duration ?? 0), ...next };
  mediaAt = Date.now();
  emit("media", media);
}

const b64 = (s: string) => btoa(unescape(encodeURIComponent(s)));
const term = (s: string) => emit("term", { type: "data", data: b64(s) });
let termLine = "";

export const mockBridge = {
  state: () => JSON.stringify(fullState()),
  insets: () => JSON.stringify({ top: 28, bottom: 16 }),
  // ?apps=40 pads the list to test paging
  apps: () => JSON.stringify(manyApps(Number(params.get("apps")) || 0)),
  launch: () => true,
  appInfo: () => {},
  openUrl: (url: string) => window.open(url, "_blank"),
  install: () => {
    setState({ phase: "installing" });
    let p = 0;
    const tick = setInterval(() => {
      p += 7;
      emit("install", { name: "download", progress: Math.min(p, 100), line: null });
      if (p >= 100) {
        clearInterval(tick);
        emit("install", { name: "packages", progress: null, line: "(12/44) Installing libstdc++" });
        later(1200, () => setState({ phase: "login", step: null }));
      }
    }, 120);
  },
  providers: () => JSON.stringify(providers),
  selectProvider: (id: string) => select(id),
  installProvider: (id: string) => {
    const wasReady = state.phase === "ready";
    setState({ phase: "installing" });
    ["Downloading", "Unpacking", "Linking binary"].forEach((line, i) =>
      later(500 * (i + 1), () => emit("install", { name: id, progress: null, line })),
    );
    later(2000, () => {
      providers = providers.map((p) => (p.id === id ? { ...p, installed: true } : { ...p, selected: wasReady ? false : p.selected }));
      select(id);
      state = { ...state, phase: providers.find((p) => p.id === id)?.connected ? "ready" : "login", step: null };
      emit("state", fullState());
    });
  },
  login: (id: string) => {
    select(id);
    pendingLogin = id;
    const method = providers.find((p) => p.id === id)?.login;
    if (method === "device") {
      later(300, () => emit("login", { stage: "device", url: "https://auth.openai.com/codex/device", code: "QX7M-4KD2P", provider: id }));
      later(6000, () => pendingLogin === id && finishLogin(id));
    } else if (method === "terminal") {
      later(300, () => emit("login", { stage: "terminal", command: `${id} auth login`, provider: id }));
    } else {
      later(300, () => emit("login", { stage: "url", url: "https://claude.ai/oauth/authorize?demo", provider: id }));
    }
  },
  loginCode: () => pendingLogin && later(800, () => finishLogin(pendingLogin!)),
  loginCheck: (id: string) => later(600, () => finishLogin(id)),
  clipboard: () => "demo-code#state-0123456789",
  cancelLogin: () => {
    emit("login", { stage: "error", text: "Cancelled", provider: pendingLogin ?? "" });
    pendingLogin = null;
  },
  signOut: (id: string) => setProviders((p) => (p.id === id ? { ...p, connected: false } : p)),
  termOpen: () => later(150, () => term("Welcome to the Linux system on your phone.\r\n# ")),
  termWrite: (text: string) => {
    if (text === "\r" || text.endsWith("\r")) {
      const line = termLine + text.replace(/\r$/, "");
      termLine = "";
      term(`${text.replace(/\r$/, "")}\r\n${line ? `mock: ${line}\r\n` : ""}# `);
      if (line === "exit") later(100, () => emit("term", { type: "exit", code: 0 }));
    } else if (text === "\x7f") {
      termLine = termLine.slice(0, -1);
      term("\b \b");
    } else {
      termLine += text;
      term(text);
    }
  },
  termResize: () => {},
  termClose: () => emit("term", { type: "exit", code: 0 }),
  canListen: () => true,
  listen: () => {
    const words = "remind me to water the plants at six".split(" ");
    emit("voice", { type: "listening" });
    const level = setInterval(() => emit("voice", { type: "level", level: Math.random() }), 90);
    words.forEach((_, i) => later(250 * (i + 1), () => emit("voice", { type: "partial", text: words.slice(0, i + 1).join(" ") })));
    later(250 * (words.length + 1), () => {
      clearInterval(level);
      emit("voice", { type: "final", text: words.join(" ") });
      emit("voice", { type: "end" });
    });
  },
  stopListening: () => {},
  cancelListening: () => emit("voice", { type: "end" }),
  speak: (text: string) => {
    emit("voice", { type: "speaking" });
    later(Math.min(6000, text.length * 60), () => emit("voice", { type: "spoken" }));
  },
  stopSpeaking: () => emit("voice", { type: "spoken" }),
  media: () => JSON.stringify(media),
  mediaRefresh: () => emit("media", media),
  mediaAccess: () => later(800, () => pushMedia({ ...sampleMedia(), position: 0 })),
  mediaControl: (action: string) => {
    if (action === "next" || action === "previous") pushMedia({ position: 0, title: action === "next" ? "Wait" : "Midnight City" });
    else pushMedia({ playing: action === "toggle" ? !media.playing : action === "play" });
    return true;
  },
  mediaSeek: (ms: number) => pushMedia({ position: ms }),
  ask: (prompt: string) => {
    const active = providers.find((p) => p.selected);
    if (active?.interactive) return emit("agent", { type: "terminal", command: `${active.id} "${prompt}"`, provider: active.id });
    const agent = (e: object, ms: number) => later(ms, () => emit("agent", e));
    setState({ running: true });
    agent({ type: "begin", prompt, provider: providers.find((p) => p.selected)?.id }, 0);
    agent({ type: "start", session: "demo" }, 200);
    agent({ type: "tool", id: "t1", name: "device_status", input: {} }, 700);
    agent({ type: "tool_done", id: "t1", ok: true }, 1100);
    agent({ type: "tool", id: "t2", name: "set_alarm", input: { hour: 7, minute: 30 } }, 1500);
    agent({ type: "tool_done", id: "t2", ok: true }, 1900);
    "Done. Your alarm is set for 7:30, and I pinned a reminder to your home screen.".split(" ").forEach((w, i) =>
      agent({ type: "delta", text: (i ? " " : "") + w }, 2100 + i * 60),
    );
    later(3200, () => {
      const when = new Date(Date.now() + 9 * 3600_000).toISOString();
      cards = [{ id: "n" + Date.now(), kind: "reminder", title: "Alarm 7:30", when, icon: "alarm", time: Date.now() }, ...cards];
      emit("cards", cards);
      agent({ type: "done", ok: true, text: "", session: "demo", ms: 3200 }, 0);
      setState({ running: false });
    });
  },
  cancel: () => emit("agent", { type: "done", ok: false, text: "Stopped" }),
  newChat: () => {},
  cards: () => JSON.stringify(cards),
  removeCard: (id: string) => {
    cards = cards.filter((c) => c.id !== id);
    emit("cards", cards);
    return true;
  },
  battery: () => JSON.stringify({ level: 82, charging: params.get("charging") === "1", full: false }),
  notificationAccess: () => media.access,
  notifications: () => JSON.stringify(media.access ? notifs : []),
  openNotification: () => true,
  dismissNotification: (key: string) => {
    notifs = notifs.filter((n) => n.key !== key);
    emit("notifications", notifs);
    return true;
  },
  expandNotifications: () => {},
  powerSave: () => params.get("save") === "1",
  // fake levels so "Move with music" can be seen in the browser
  audioStart: () => {
    clearInterval(audioTimer);
    audioTimer = window.setInterval(() => emit("audio", { bass: Math.random(), mid: Math.random() * 0.7, high: Math.random() * 0.5 }), 50);
    return true;
  },
  audioStop: () => clearInterval(audioTimer),
  usage: () => later(300, () => emit("usage", {
    available: true,
    session: { percent: 42, resetsAt: new Date(Date.now() + 2 * 3600_000 + 600_000).toISOString() },
    week: { percent: 18, resetsAt: new Date(Date.now() + 4 * 86400_000).toISOString() },
  })),
  isDefaultLauncher: () => false,
  makeDefaultLauncher: () => {},
  haptic: () => {},
};
