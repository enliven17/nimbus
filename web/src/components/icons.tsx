import { AlarmClock, Banknote, Calendar, Car, Check, Mail, MapPin, Music, Plane, ShoppingCart, Sparkles, StickyNote, TrainFront, Utensils, type LucideIcon } from "lucide-react";

const ICONS: Record<string, LucideIcon> = {
  sparkles: Sparkles, plane: Plane, car: Car, train: TrainFront, calendar: Calendar, alarm: AlarmClock, mail: Mail,
  cart: ShoppingCart, note: StickyNote, map: MapPin, music: Music, check: Check, food: Utensils, money: Banknote,
};

export const cardIcon = (name: string): LucideIcon => ICONS[name] ?? Sparkles;

export function timeAgo(ms: number, now = Date.now()): string {
  const s = Math.max(0, Math.round((now - ms) / 1000));
  if (s < 60) return "just now";
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min${m === 1 ? "" : "s"} ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} hour${h === 1 ? "" : "s"} ago`;
  const d = Math.round(h / 24);
  return `${d} day${d === 1 ? "" : "s"} ago`;
}
