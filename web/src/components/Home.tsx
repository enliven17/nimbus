import { AnimatePresence, m } from "motion/react";
import { LayoutGrid, Settings2 } from "lucide-react";
import { memo, useRef } from "react";
import { spring } from "../lib/motion";
import { usePress } from "../lib/usePress";
import { native, type Card } from "../native";
import { useNow } from "../useOrb";
import CardView from "./cards/CardView";
import { cardIcon, timeAgo } from "./icons";
import Widgets from "./widgets/Widgets";

interface Props {
  cards: Card[];
  running: boolean;
  steps: number;
  onApps: () => void;
  onTerminal: () => void;
  onSettings: () => void;
  onOpenRun: () => void;
  onAsk: (text: string) => void;
}

export default function Home({ cards, running, steps, onApps, onTerminal, onSettings, onOpenRun, onAsk }: Props) {
  const now = useNow();
  const scroller = useRef<HTMLDivElement>(null);
  const swipe = useRef<{ x: number; y: number } | null>(null);
  const latest = cards[0];

  // Swipe up opens apps, but only once the page itself has nothing left to scroll
  const atBottom = () => {
    const el = scroller.current;
    return !el || el.scrollTop + el.clientHeight >= el.scrollHeight - 2;
  };

  return (
    <div
      ref={scroller}
      className="no-scrollbar pt-safe relative flex h-full flex-col overflow-y-auto px-4"
      onPointerDown={(e) => (swipe.current = { x: e.clientX, y: e.clientY })}
      onPointerUp={(e) => {
        const s = swipe.current;
        swipe.current = null;
        if (s && s.y - e.clientY > 70 && Math.abs(e.clientX - s.x) < 60 && atBottom()) onApps();
      }}
    >
      <TopBar count={cards.length} onApps={onApps} onTerminal={onTerminal} onSettings={onSettings} />

      <div className="mt-4 min-h-[76px]">
        <AnimatePresence mode="popLayout">{latest ? <Latest key={latest.id} card={latest} now={now.getTime()} /> : null}</AnimatePresence>
      </div>

      <div className="min-h-4 flex-1" />

      <m.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ ...spring, delay: 0.05 }} className="px-1">
        <h1 className="text-[44px] font-normal leading-[1.05] tracking-[-0.03em]">
          {cards.length ? `${cards.length} ${cards.length === 1 ? "thing" : "things"}` : "All clear"}
        </h1>
        <p className="mt-1 text-[15px] text-ink-soft">{greeting(now)}</p>
      </m.div>

      <m.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ ...spring, delay: 0.1 }} className="glass mt-4 space-y-2 rounded-[30px] p-2 shadow-float">
        <Widgets now={now} running={running} steps={steps} onOpenRun={onOpenRun} onAsk={onAsk} />
        <CardRail cards={cards} now={now.getTime()} />
      </m.div>

      {/* room for the prompt bar */}
      <div className="shrink-0" style={{ height: "calc(84px + var(--sab))" }} />
    </div>
  );
}

const TopBar = memo(function TopBar({ count, onApps, onTerminal, onSettings }: { count: number; onApps: () => void; onTerminal: () => void; onSettings: () => void }) {
  const press = usePress({
    onTap: () => { native.haptic(); onApps(); },
    onLong: () => { native.haptic("long"); onTerminal(); },
  });
  return (
    <div className="flex items-center justify-between">
      <m.button whileTap={{ scale: 0.95 }} {...press} aria-label="Apps. Long press for Terminal" className="relative flex h-10 items-center gap-2 pl-3 pr-4 text-[14px] font-medium">
        <m.span layoutId="apps-surface" className="glass absolute inset-0 shadow-card" style={{ borderRadius: 999 }} transition={spring} />
        <LayoutGrid className="relative h-4 w-4" strokeWidth={1.8} />
        <span className="relative">Apps</span>
      </m.button>
      <div className="flex items-center gap-2">
        <m.button whileTap={{ scale: 0.92 }} onClick={() => { native.haptic(); onSettings(); }} className="glass grid h-10 w-10 place-items-center rounded-full shadow-card" aria-label="Settings">
          <Settings2 className="h-[18px] w-[18px]" strokeWidth={1.8} />
        </m.button>
        <div className="glass grid h-10 min-w-10 place-items-center rounded-full px-3 text-[14px] font-medium shadow-card" aria-label={`${count} pinned`}>{count}</div>
      </div>
    </div>
  );
});

function Latest({ card, now }: { card: Card; now: number }) {
  const Icon = cardIcon(card.icon);
  return (
    <m.div layout initial={{ opacity: 0, y: -14, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -10, scale: 0.97 }} transition={spring} className="relative">
      <div className="glass absolute inset-x-4 -bottom-2 h-full rounded-[22px] opacity-60" />
      <div className="glass relative flex items-center gap-3 rounded-[22px] p-3 shadow-card">
        <div className="grid h-11 w-11 shrink-0 place-items-center rounded-[14px] bg-surface/80">
          <Icon className="h-5 w-5 text-accent-deep" strokeWidth={1.8} />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline justify-between gap-2">
            <p className="truncate text-[15px] font-medium">{card.title}</p>
            <p className="shrink-0 text-[12px] text-ink-faint">{timeAgo(card.time, now)}</p>
          </div>
          {card.subtitle && <p className="truncate text-[13px] text-ink-soft">{card.subtitle}</p>}
        </div>
      </div>
    </m.div>
  );
}

function CardRail({ cards, now }: { cards: Card[]; now: number }) {
  if (!cards.length) {
    return <div className="rounded-[24px] bg-surface/60 p-4 text-[14px] text-ink-soft">Ask for anything below. Things worth keeping land here, and Axo keeps them tidy.</div>;
  }
  return (
    <div className="no-scrollbar -mx-2 flex snap-x snap-mandatory gap-2 overflow-x-auto px-2 pb-0.5">
      <AnimatePresence mode="popLayout">
        {cards.map((card, i) => (
          <CardView key={card.id} card={card} now={now} index={i} />
        ))}
      </AnimatePresence>
    </div>
  );
}

function greeting(d: Date) {
  const h = d.getHours();
  if (h < 5) return "Good night";
  if (h < 12) return "Good morning";
  if (h < 18) return "Good afternoon";
  return "Good evening";
}
