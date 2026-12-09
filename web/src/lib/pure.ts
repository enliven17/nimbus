/** Small pure helpers for media, terminal bytes, keys and providers. */
import type { Media, OrbState, Provider } from "../native";

/** Current playback position: native reports a snapshot, so extrapolate from when it arrived. */
export function mediaPosition(m: Media, receivedAt: number, now: number): number {
  const base = m.position ?? 0;
  const moved = m.playing ? (now - receivedAt) * (m.speed || 1) : 0;
  const max = m.duration && m.duration > 0 ? m.duration : Infinity;
  return Math.min(Math.max(base + moved, 0), max);
}

export function formatMs(ms: number): string {
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/** Base64 to raw bytes; the terminal must not decode UTF-8 itself since a character can split across chunks. */
export function decodeBase64(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/** Applies a sticky Ctrl to one typed key: "c" becomes ^C. Other input passes through. */
export function withCtrl(data: string): string {
  if (data.length !== 1) return data;
  const code = data.toUpperCase().charCodeAt(0);
  return code >= 64 && code <= 95 ? String.fromCharCode(code & 31) : data;
}

const FEATURED = ["claude", "codex", "gemini"];

/** Featured providers first in their fixed order, the rest as native sent them. */
export function sortProviders(list: Provider[]): Provider[] {
  const rank = (p: Provider) => {
    const i = FEATURED.indexOf(p.id);
    return i < 0 ? FEATURED.length : i;
  };
  return list.map((p, i) => ({ p, i })).sort((a, b) => rank(a.p) - rank(b.p) || a.i - b.i).map(({ p }) => p);
}

/** Setup shows until Linux is ready and at least one AI is connected. */
export function needsSetup(s: OrbState): boolean {
  if (s.phase === "ready") return false;
  if (s.phase === "fresh") return true;
  return !(s.providers ?? []).some((p) => p.connected);
}

/** True while an AI's CLI (not the base system) is installing. */
export function isProviderStep(name: string | undefined): boolean {
  return !!name && !["download", "extract", "packages"].includes(name);
}


/** "resets in 2h 10m" style text for a usage window. */
export function resetsIn(iso: string | undefined, now: number): string {
  const t = iso ? Date.parse(iso) : NaN;
  if (Number.isNaN(t)) return "";
  const mins = Math.max(0, Math.round((t - now) / 60_000));
  if (mins < 1) return "resets now";
  const d = Math.floor(mins / 1440);
  const h = Math.floor((mins % 1440) / 60);
  const m = mins % 60;
  if (d) return `resets in ${d}d ${h}h`;
  return h ? `resets in ${h}h ${m}m` : `resets in ${m}m`;
}

/** Chat pacing: how much of the streamed reply to show next. Steady when caught up, faster with a big backlog. */
export function nextReveal(shown: number, target: string, dtMs: number, finished: boolean): number {
  if (shown >= target.length) return target.length;
  const backlog = target.length - shown;
  const cps = (finished ? 90 : 45) + backlog * 0.6;
  let next = Math.min(target.length, shown + Math.max(1, Math.round((cps * dtMs) / 1000)));
  // stop on a word boundary so words appear whole
  while (next < target.length && !/\s/.test(target[next])) next++;
  return next;
}

/** A pasted sign-in code rather than a URL or a sentence. */
export function looksLikeCode(s: string) {
  return s.length >= 16 && s.length <= 512 && !/\s/.test(s) && !s.startsWith("http");
}

/** Claude's code is two long parts joined by "#": safe to send the moment it is pasted. */
export function looksLikeFullCode(s: string) {
  const [a, b, extra] = s.split("#");
  return looksLikeCode(s) && extra === undefined && !!a && !!b && a.length >= 8 && b.length >= 8;
}
