/** Sample data for the desktop browser mock. */
import type { Card, Media, PhoneNotification, Provider } from "./native";

const at = (h: number, m = 0, dayOffset = 0) => {
  const d = new Date();
  d.setDate(d.getDate() + dayOffset);
  d.setHours(h, m, 0, 0);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(h)}:${pad(m)}:00`;
};

export const sampleCards = (): Card[] => [
  { id: "c1", kind: "travel", icon: "plane", title: "Flight to New York", subtitle: "BA 117", when: at(11, 20, 1), time: Date.now() - 120_000,
    facts: [{ label: "From", value: "LHR" }, { label: "To", value: "JFK" }, { label: "Departs", value: "11:20" }, { label: "Arrives", value: "14:05" }, { label: "Seat", value: "14A" }] },
  { id: "c2", kind: "reminder", icon: "alarm", title: "Call mum", when: new Date(Date.now() + 3 * 3600_000).toISOString(), time: Date.now() - 300_000 },
  { id: "c3", kind: "list", icon: "cart", title: "Groceries", time: Date.now() - 900_000,
    items: ["Oat milk", "Eggs", "Spinach", "Coffee beans", "Lemons", "Pasta", "Parmesan"] },
  { id: "c4", kind: "event", icon: "calendar", title: "Dentist", subtitle: "Smile Studio, Baker St", when: at(15, 0, 2), time: Date.now() - 3600_000 },
  { id: "c5", kind: "place", icon: "map", title: "Dishoom Covent Garden", subtitle: "12 Upper St Martin's Ln, London", url: "https://maps.google.com/?q=Dishoom", time: Date.now() - 7200_000 },
  { id: "c6", kind: "note", icon: "note", title: "Wifi at the cabin", body: "Network: Pinewood\nPassword: maple-lake-42\nRouter is behind the bookshelf.", time: Date.now() - 9000_000 },
  { id: "c7", kind: "link", icon: "sparkles", title: "Sourdough guide", subtitle: "The one with the 3 day schedule", url: "https://www.theperfectloaf.com/beginners-sourdough-bread/", time: Date.now() - 12000_000 },
  { id: "c8", icon: "food", title: "Dinner booked", subtitle: "Fri 20:00", body: "Table for 4", time: Date.now() - 20000_000 },
];

export const sampleProviders = (): Provider[] => [
  { id: "claude", name: "Claude", maker: "Anthropic", installed: true, connected: true, selected: true, login: "code" },
  { id: "codex", name: "ChatGPT", maker: "OpenAI", installed: false, connected: false, selected: false, login: "device" },
  { id: "gemini", name: "Gemini", maker: "Google", installed: false, connected: false, selected: false, login: "terminal" },
  { id: "copilot", name: "Copilot", maker: "GitHub", installed: false, connected: false, selected: false, login: "terminal" },
  { id: "opencode", name: "OpenCode", maker: "SST", installed: false, connected: false, selected: false, login: "terminal" },
  { id: "qwen", name: "Qwen", maker: "Alibaba", installed: false, connected: false, selected: false, login: "terminal" },
  { id: "kimi", name: "Kimi", maker: "Moonshot AI", installed: false, connected: false, selected: false, login: "terminal" },
  { id: "crush", name: "Crush", maker: "Charm", installed: false, connected: false, selected: false, login: "terminal" },
  { id: "grok", name: "Grok", maker: "xAI", installed: true, connected: true, selected: false, login: "terminal", interactive: true },
];

const ART = `data:image/svg+xml,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ff9a62"/><stop offset="1" stop-color="#7b4dff"/></linearGradient></defs><rect width="96" height="96" fill="url(#g)"/><circle cx="48" cy="48" r="22" fill="none" stroke="#fff" stroke-opacity=".7" stroke-width="3"/><circle cx="48" cy="48" r="5" fill="#fff"/></svg>`,
)}`;

export const sampleMedia = (): Media => ({
  access: true, active: true, app: "com.spotify.music", title: "Midnight City", artist: "M83", album: "Hurry Up, We're Dreaming",
  duration: 243_000, position: 61_000, updated: 0, speed: 1, playing: true, art: ART, colors: ["#ff9a62", "#7b4dff"],
});

export const sampleNotifications = (): PhoneNotification[] => [
  { key: "n1", pkg: "com.example.messages", app: "Messages", title: "Deniz", text: "Running 10 min late, save me a seat", time: Date.now() - 4 * 60_000, clearable: true },
  { key: "n2", pkg: "com.example.gmail", app: "Gmail", title: "Your order shipped", text: "Arrives Thursday", time: Date.now() - 40 * 60_000, clearable: true },
  { key: "n3", pkg: "com.example.calendar", app: "Calendar", title: "Dentist tomorrow", text: "15:00 at Smile Studio", time: Date.now() - 2 * 3600_000, clearable: true },
  { key: "n4", pkg: "com.example.whatsapp", app: "WhatsApp", title: "Family", text: "Mum: photos from Sunday", time: Date.now() - 3 * 3600_000, clearable: true },
];

const CATEGORY: Record<string, string> = {
  Camera: "photos", Photos: "photos", Spotify: "music", YouTube: "video", WhatsApp: "social", Messages: "social",
  Drive: "work", Gmail: "work", Calendar: "work", Notes: "work", Clock: "tools", Files: "tools",
};

export const sampleApps = [
  "Calendar", "Camera", "Chrome", "Clock", "Contacts", "Drive", "Files", "Gmail", "Maps", "Messages",
  "Phone", "Photos", "Play Store", "Settings", "Spotify", "YouTube", "WhatsApp", "Notes",
].map((label) => ({ label, pkg: `com.example.${label.toLowerCase().replace(/\s/g, "")}`, category: CATEGORY[label] }));
