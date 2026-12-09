import { AnimatePresence, motion } from "motion/react";
import { BatteryCharging, Check, LayoutGrid, MoreHorizontal, Settings2 } from "lucide-react";
import { useRef } from "react";
import { native, type Card } from "../native";
import { useBattery, useNow } from "../useOrb";
import { cardIcon, timeAgo } from "./icons";

const spring = { type: "spring", stiffness: 380, damping: 32 } as const;

interface Props {
  cards: Card[];
  running: boolean;
  onApps: () => void;
  onSettings: () => void;
  onOpenRun: () => void;
}

export default function Home({ cards, running, onApps, onSettings, onOpenRun }: Props) {
  const now = useNow();
  const swipe = useRef<{ x: number; y: number } | null>(null);
  const latest = cards[0];

  return (
    <div
      className="pt-safe relative flex h-full flex-col px-4"
      onPointerDown={(e) => (swipe.current = { x: e.clientX, y: e.clientY })}
      onPointerUp={(e) => {
        const s = swipe.current;
        swipe.current = null;
        if (s && s.y - e.clientY > 70 && Math.abs(e.clientX - s.x) < 60) onApps();
      }}
    >
      <TopBar count={cards.length} running={running} onApps={onApps} onSettings={onSettings} onOpenRun={onOpenRun} />

      <div className="mt-4 min-h-[76px]">
        <AnimatePresence mode="popLayout">
          {latest ? <Latest key={latest.id} card={latest} now={now.getTime()} /> : null}
        </AnimatePresence>
      </div>

      <div className="flex-1" />

      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ ...spring, delay: 0.05 }} className="px-1">
        <h1 className="text-[44px] font-normal leading-[1.05] tracking-[-0.03em]">
          {cards.length ? `${cards.length} ${cards.length === 1 ? "thing" : "things"}` : "All clear"}
        </h1>
        <p className="mt-1 text-[15px] text-ink-soft">{greeting(now)}</p>
      </motion.div>

      <div className="glass mt-4 rounded-[30px] p-2 shadow-float">
        <Widgets now={now} running={running} onOpenRun={onOpenRun} />
        <CardRail cards={cards} now={now.getTime()} />
      </div>

      {/* room for the prompt bar */}
      <div className="h-[92px] shrink-0" style={{ height: "calc(84px + var(--sab))" }} />
    </div>
  );
}

function TopBar({ count, running, onApps, onSettings, onOpenRun }: { count: number; running: boolean; onApps: () => void; onSettings: () => void; onOpenRun: () => void }) {
  return (
    <div className="flex items-center justify-between">
      <motion.button whileTap={{ scale: 0.95 }} onClick={() => { native.haptic(); onApps(); }} className="glass flex h-10 items-center gap-2 rounded-full pl-3 pr-4 text-[14px] font-medium shadow-card">
        <LayoutGrid className="h-4 w-4" strokeWidth={1.8} />
        Apps
      </motion.button>
      <div className="flex items-center gap-2">
        <motion.button whileTap={{ scale: 0.92 }} onClick={() => { native.haptic(); onSettings(); }} className="glass grid h-10 w-10 place-items-center rounded-full shadow-card" aria-label="Settings">
          <Settings2 className="h-[18px] w-[18px]" strokeWidth={1.8} />
        </motion.button>
        <motion.button whileTap={{ scale: 0.92 }} onClick={onOpenRun} className="relative grid h-10 w-10 place-items-center rounded-full shadow-card" aria-label="Conversation"
          style={{ background: "radial-gradient(circle at 35% 30%,#fffdf8 0%,#ffaf88 45%,#ff4b6e 80%,#b965d8 100%)" }}>
          {running && <span className="absolute -right-0.5 -top-0.5 h-3 w-3 animate-pulse rounded-full border-2 border-white bg-coral" />}
        </motion.button>
        <div className="glass grid h-10 min-w-10 place-items-center rounded-full px-3 text-[14px] font-medium shadow-card">{count}</div>
      </div>
    </div>
  );
}

function Latest({ card, now }: { card: Card; now: number }) {
  const Icon = cardIcon(card.icon);
  return (
    <motion.div layout initial={{ opacity: 0, y: -14, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -10, scale: 0.97 }} transition={spring} className="relative">
      <div className="glass absolute inset-x-4 -bottom-2 h-full rounded-[22px] opacity-60" />
      <div className="glass relative flex items-center gap-3 rounded-[22px] p-3 shadow-card">
        <div className="grid h-11 w-11 shrink-0 place-items-center rounded-[14px] bg-white/80">
          <Icon className="h-5 w-5 text-coral-deep" strokeWidth={1.8} />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline justify-between gap-2">
            <p className="truncate text-[15px] font-medium">{card.title}</p>
            <p className="shrink-0 text-[12px] text-ink-faint">{timeAgo(card.time, now)}</p>
          </div>
          {card.subtitle && <p className="truncate text-[13px] text-ink-soft">{card.subtitle}</p>}
        </div>
      </div>
    </motion.div>
  );
}

function Widgets({ now, running, onOpenRun }: { now: Date; running: boolean; onOpenRun: () => void }) {
  const battery = useBattery();
  const r = 13;
  const c = 2 * Math.PI * r;
  return (
    <div className="no-scrollbar flex gap-2 overflow-x-auto">
      <div className="flex h-[52px] shrink-0 items-center gap-3 rounded-full bg-white/75 pl-2 pr-4">
        <span className="rounded-full bg-ink px-2.5 py-1 text-[12px] font-medium text-white">
          {now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
        </span>
        <span className="text-[13px] leading-tight">
          <span className="block font-medium">{now.toLocaleDateString([], { weekday: "long" })}</span>
          <span className="block text-ink-soft">{now.toLocaleDateString([], { day: "numeric", month: "short" })}</span>
        </span>
      </div>
      <div className="flex h-[52px] shrink-0 items-center gap-2 rounded-full bg-[#fde3d6] pl-4 pr-1.5">
        <span className="text-[13px] leading-tight">
          <span className="block font-medium">{battery.level}%</span>
          <span className="block text-ink-soft">{battery.charging ? "Charging" : "Battery"}</span>
        </span>
        <svg width="34" height="34" viewBox="0 0 34 34" className="-rotate-90">
          <circle cx="17" cy="17" r={r} fill="none" stroke="rgba(242,119,79,0.2)" strokeWidth="4" />
          <circle cx="17" cy="17" r={r} fill="none" stroke="#f2774f" strokeWidth="4" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - battery.level / 100)} />
        </svg>
        {battery.charging && <BatteryCharging className="-ml-7 mr-2 h-3.5 w-3.5 text-coral-deep" />}
      </div>
      <AnimatePresence>
        {running && (
          <motion.button initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.9 }} onClick={onOpenRun}
            className="flex h-[52px] shrink-0 items-center gap-2 rounded-full bg-ink px-4 text-[13px] font-medium text-white">
            <span className="h-2 w-2 animate-pulse rounded-full bg-coral" />
            Working
          </motion.button>
        )}
      </AnimatePresence>
    </div>
  );
}

function CardRail({ cards, now }: { cards: Card[]; now: number }) {
  if (!cards.length) {
    return (
      <div className="mt-2 rounded-[24px] bg-white/60 p-4 text-[14px] text-ink-soft">
        Ask for anything below. Results you will want later show up here.
      </div>
    );
  }
  return (
    <div className="no-scrollbar -mx-2 mt-2 flex snap-x snap-mandatory gap-2 overflow-x-auto px-2 pb-0.5">
      <AnimatePresence initial={false}>
        {cards.map((card) => (
          <HomeCard key={card.id} card={card} now={now} />
        ))}
      </AnimatePresence>
    </div>
  );
}

function HomeCard({ card, now }: { card: Card; now: number }) {
  const Icon = cardIcon(card.icon);
  const done = () => {
    native.haptic("confirm");
    native.removeCard(card.id);
  };
  return (
    <motion.div layout initial={{ opacity: 0, scale: 0.92 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.85, transition: { duration: 0.18 } }} transition={spring}
      className="relative flex h-[156px] w-[calc(50%-4px)] shrink-0 snap-start flex-col rounded-[24px] bg-white/80 p-3.5">
      <div className="flex items-start justify-between gap-2">
        <p className="line-clamp-2 text-[14px] font-medium leading-snug">{card.title}</p>
        <MoreHorizontal className="h-4 w-4 shrink-0 text-ink-faint" />
      </div>
      <div className="mt-auto pr-11">
        {card.subtitle && <p className="line-clamp-2 text-[19px] leading-tight tracking-[-0.01em]">{card.subtitle}</p>}
        {card.body && <p className="mt-1 line-clamp-2 whitespace-pre-line text-[12px] text-ink-soft">{card.body}</p>}
        {!card.subtitle && !card.body && <Icon className="h-8 w-8 text-coral" strokeWidth={1.5} />}
        <p className="mt-1 text-[11px] text-ink-faint">{timeAgo(card.time, now)}</p>
      </div>
      <motion.button whileTap={{ scale: 0.88 }} onClick={done} aria-label="Done"
        className="absolute bottom-3 right-3 grid h-10 w-10 place-items-center rounded-full bg-coral text-white shadow-[0_8px_18px_-8px_rgba(224,96,58,0.9)]">
        <Check className="h-[18px] w-[18px]" strokeWidth={2.2} />
      </motion.button>
    </motion.div>
  );
}

function greeting(d: Date) {
  const h = d.getHours();
  if (h < 5) return "Good night";
  if (h < 12) return "Good morning";
  if (h < 18) return "Good afternoon";
  return "Good evening";
}
