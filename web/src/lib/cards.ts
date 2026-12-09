/** Pure helpers that turn a pinned card's loose fields into what each renderer needs. */
import type { Card, Fact } from "../native";

export type CardKind = "event" | "travel" | "reminder" | "list" | "place" | "music" | "note" | "link" | "generic";

const KINDS: CardKind[] = ["event", "travel", "reminder", "list", "place", "music", "note", "link"];

/** The agent may send arrays as JSON strings; accept both. */
function asArray(v: unknown): unknown[] {
  if (Array.isArray(v)) return v;
  if (typeof v === "string") {
    try {
      const parsed: unknown = JSON.parse(v);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return [];
}

export function cardItems(c: Pick<Card, "items">): string[] {
  return asArray(c.items).map((i) => (typeof i === "string" ? i.trim() : "")).filter(Boolean);
}

export function cardFacts(c: Pick<Card, "facts">): Fact[] {
  return asArray(c.facts)
    .map((f) => (f && typeof f === "object" ? (f as Record<string, unknown>) : {}))
    .map((f) => ({ label: String(f.label ?? "").trim(), value: String(f.value ?? "").trim() }))
    .filter((f) => f.label && f.value);
}

/** Which renderer a card gets: its declared kind when the data fits, else a guess, else generic. */
export function cardKind(c: Card): CardKind {
  const declared = KINDS.find((k) => k === c.kind);
  if (declared === "list" && cardItems(c).length === 0) return "generic";
  if (declared === "travel" && !route(c) && !c.subtitle) return "generic";
  if (declared) return declared;
  if (cardItems(c).length) return "list";
  if (["plane", "train", "car"].includes(c.icon) && route(c)) return "travel";
  return "generic";
}

const FROM = /^(from|origin|depart(ure|s)?( from)?|leaving)$/i;
const TO = /^(to|destination|arriv(al|es)?( at)?|going to)$/i;

export interface Route {
  from: string;
  to: string;
  rest: Fact[];
}

/** FROM and TO for a travel card, read from its facts. */
export function route(c: Pick<Card, "facts">): Route | null {
  const facts = cardFacts(c);
  const from = facts.find((f) => FROM.test(f.label));
  const to = facts.find((f) => TO.test(f.label));
  if (!from || !to) return null;
  return { from: from.value, to: to.value, rest: facts.filter((f) => f !== from && f !== to) };
}

export function parseWhen(iso: string | undefined): Date | null {
  if (!iso) return null;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** "in 3h", "in 20 min", "2 days ago". */
export function relativeTime(target: number, now: number): string {
  const diff = target - now;
  const mins = Math.round(Math.abs(diff) / 60_000);
  if (mins < 1) return "now";
  const span = mins < 60 ? `${mins} min` : mins < 60 * 24 ? `${Math.round(mins / 60)}h` : `${Math.round(mins / 1440)} day${Math.round(mins / 1440) === 1 ? "" : "s"}`;
  return diff > 0 ? `in ${span}` : `${span} ago`;
}

export function domain(url: string | undefined): string {
  if (!url) return "";
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

/** Only http(s) links leave the launcher; anything else is ignored. */
export function safeUrl(url: string | undefined): string | null {
  return url && /^https?:\/\//i.test(url) ? url : null;
}
