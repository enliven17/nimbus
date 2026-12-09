/** Stand-in for the Kotlin bridge when the page runs in a desktop browser (vite dev). */
import type { Card, OrbState } from "./native";

const emit = (type: string, payload: unknown) => setTimeout(() => window.__orb?.(type, payload), 0);
const later = (ms: number, fn: () => void) => setTimeout(fn, ms);

const phase = (new URLSearchParams(location.search).get("phase") ?? "ready") as OrbState["phase"];
let state: OrbState = { phase, step: null, error: null, running: false };
let cards: Card[] = [
  { id: "a1", title: "Flight booked", subtitle: "LHR to JFK, 11:20", body: "Seat 14A\nGate opens 10:35", icon: "plane", time: Date.now() - 120000 },
  { id: "a2", title: "Taxi to airport", subtitle: "Pickup in 5 min", body: "", icon: "car", time: Date.now() - 600000 },
  { id: "a3", title: "Dentist", subtitle: "Thu 15:00", body: "", icon: "calendar", time: Date.now() - 3600000 },
];

const apps = [
  "Calendar", "Camera", "Chrome", "Clock", "Contacts", "Drive", "Files", "Gmail", "Maps", "Messages",
  "Phone", "Photos", "Play Store", "Settings", "Spotify", "YouTube", "WhatsApp", "Notes",
].map((label) => ({ label, pkg: `com.example.${label.toLowerCase().replace(/\s/g, "")}` }));

function setState(next: Partial<OrbState>) {
  state = { ...state, ...next };
  emit("state", state);
}

export const mockBridge = {
  state: () => JSON.stringify(state),
  insets: () => JSON.stringify({ top: 28, bottom: 16 }),
  apps: () => JSON.stringify(apps),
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
        later(900, () => emit("install", { name: "claude", progress: null, line: "Installing Claude Code native build" }));
        later(2000, () => setState({ phase: "login", step: null }));
      }
    }, 120);
  },
  login: () => {
    emit("login", { stage: "url", url: "https://claude.ai/oauth/authorize?demo" });
    later(2500, () => {
      emit("login", { stage: "done" });
      setState({ phase: "ready" });
    });
  },
  loginCode: () => {},
  clipboard: () => "demo-code#state",
  cancelLogin: () => emit("login", { stage: "error", text: "Cancelled" }),
  signOut: () => setState({ phase: "login" }),
  ask: (prompt: string) => {
    const agent = (e: object, ms: number) => later(ms, () => emit("agent", e));
    setState({ running: true });
    agent({ type: "begin", prompt }, 0);
    agent({ type: "start", session: "demo" }, 200);
    agent({ type: "tool", id: "t1", name: "device_status", input: {} }, 700);
    agent({ type: "tool_done", id: "t1", ok: true }, 1100);
    agent({ type: "tool", id: "t2", name: "set_alarm", input: { hour: 7, minute: 30 } }, 1500);
    agent({ type: "tool_done", id: "t2", ok: true }, 1900);
    "Done. Your alarm is set for 7:30, and I pinned a reminder to your home screen.".split(" ").forEach((w, i) =>
      agent({ type: "delta", text: (i ? " " : "") + w }, 2100 + i * 60),
    );
    later(3200, () => {
      cards = [{ id: "n" + Date.now(), title: "Alarm 7:30", subtitle: "Tomorrow", body: "", icon: "alarm", time: Date.now() }, ...cards];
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
  battery: () => JSON.stringify({ level: 82, charging: false }),
  isDefaultLauncher: () => false,
  makeDefaultLauncher: () => {},
  haptic: () => {},
};
