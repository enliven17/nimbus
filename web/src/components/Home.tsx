import { AnimatePresence, m } from "motion/react";
import { LayoutGrid, Settings2 } from "lucide-react";
import { memo, useRef } from "react";
import type { HeadlineContext } from "../lib/headlines";
import { classifySwipe, inHorizontalScroller } from "../lib/gesture";
import { spring } from "../lib/motion";
import { usePress } from "../lib/usePress";
import { native, type App, type Card } from "../native";
import { useNow } from "../useOrb";
import CardView from "./cards/CardView";
import AccessCard from "./home/AccessCard";
import ControlCard from "./home/ControlCard";
import Dock from "./home/Dock";
import Headline from "./home/Headline";
import { cardIcon, timeAgo } from "./icons";
import Widgets from "./widgets/Widgets";

interface Props {
  cards: Card[];
  apps: App[] | null;
  running: boolean;
  failed: boolean;
  steps: number;
  claude: boolean;
  /** Changes each time home comes back into view, to vary the headline. */
  seed: number;
  headline: Omit<HeadlineContext, "name" | "hour" | "weekend" | "cards" | "running">;
  onApps: () => void;
  onTerminal: () => void;
  onSettings: () => void;
  onOpenRun: () => void;
  onAsk: (text: string) => void;
  /** Focus the prompt input (must run inside the gesture so Android shows the keyboard). */
  onFocusPrompt: () => void;
}

export default function Home(p: Props) {
  const now = useNow();
  const scroller = useRef<HTMLDivElement>(null);
  const swipe = useRef<{ x: number; y: number; top: boolean; bottom: boolean; hscroll: boolean } | null>(null);
  const latest = p.cards[0];

  const edges = () => {
    const el = scroller.current;
    return el ? { top: el.scrollTop <= 0, bottom: el.scrollTop + el.clientHeight >= el.scrollHeight - 2 } : { top: true, bottom: true };
  };

  return (
    <div
      ref={scroller}
      className="no-scrollbar pt-safe relative flex h-full flex-col overflow-y-auto px-[clamp(12px,4vw,32px)]"
      // Touch events, not pointer events: those get cancelled the moment the page starts to pan
      onTouchStart={(e) => {
        const t = e.touches[0];
        swipe.current = e.touches.length === 1 ? { x: t.clientX, y: t.clientY, ...edges(), hscroll: inHorizontalScroller(e.target) } : null;
      }}
      onTouchEnd={(e) => {
        const s = swipe.current;
        swipe.current = null;
        const t = e.changedTouches[0];
        if (!s || !t || (e.target as HTMLElement).closest("input,textarea")) return;
        const dir = classifySwipe(s, { x: t.clientX, y: t.clientY }, window.innerWidth);
        // Up (once the page cannot scroll further) opens the keyboard; down from the top pulls the shade; left to right opens apps
        if (dir === "up" && s.bottom) p.onFocusPrompt();
        else if (dir === "down" && s.top) native.expandNotifications();
        else if (dir === "right" && !s.hscroll) p.onApps();
      }}
    >
      <TopBar count={p.cards.length} onApps={p.onApps} onTerminal={p.onTerminal} onSettings={p.onSettings} />

      <div className="mt-4 flex flex-1 flex-col gap-4 tab:landscape:grid tab:landscape:grid-cols-2 tab:landscape:items-start tab:landscape:gap-8">
        <section className="flex flex-col tab:landscape:sticky tab:landscape:top-0 tab:landscape:order-2 tab:landscape:min-h-[calc(100dvh-var(--sat)-170px)] tab:landscape:self-start">
          <div className="min-h-[76px]">
            <AnimatePresence mode="popLayout">{latest ? <Latest key={latest.id} card={latest} now={now.getTime()} /> : null}</AnimatePresence>
          </div>
          <div className="min-h-4 flex-1" />
          <Headline seed={p.seed} ctx={{ ...p.headline, hour: now.getHours(), weekend: [0, 6].includes(now.getDay()), cards: p.cards.length, running: p.running }} />
        </section>

        <m.section initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ ...spring, delay: 0.1 }} className="glass space-y-2 rounded-[30px] p-2">
          <AccessCard />
          <ControlCard />
          <Widgets now={now} running={p.running} failed={p.failed} steps={p.steps} claude={p.claude} onOpenRun={p.onOpenRun} onAsk={p.onAsk} onTerminal={p.onTerminal} />
          {p.cards.length > 0 && <CardGrid cards={p.cards} now={now.getTime()} />}
          {/* stays reachable above the prompt bar while the widgets scroll */}
          <div className="sticky z-10" style={{ bottom: "calc(84px + var(--sab))" }}><Dock apps={p.apps} /></div>
        </m.section>
      </div>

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
        <span className="glass absolute inset-0 rounded-full" />
        <LayoutGrid className="relative h-4 w-4" strokeWidth={1.8} />
        <span className="relative">Apps</span>
      </m.button>
      <div className="flex items-center gap-2">
        <m.button whileTap={{ scale: 0.92 }} onClick={() => { native.haptic(); onSettings(); }} className="glass grid h-10 w-10 place-items-center rounded-full" aria-label="Settings">
          <Settings2 className="h-[18px] w-[18px]" strokeWidth={1.8} />
        </m.button>
        {count > 0 && <div className="glass grid h-10 min-w-10 place-items-center rounded-full px-3 text-[14px] font-medium" aria-label={`${count} pinned`}>{count}</div>}
      </div>
    </div>
  );
});

function Latest({ card, now }: { card: Card; now: number }) {
  const Icon = cardIcon(card.icon);
  return (
    <m.div layout initial={{ opacity: 0, y: -14, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -10, scale: 0.97 }} transition={spring}
      className="glass flex items-center gap-3 rounded-[22px] p-3">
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
    </m.div>
  );
}

/** Pinned cards wrap in a grid (never scroll sideways); wide kinds take two columns. */
function CardGrid({ cards, now }: { cards: Card[]; now: number }) {
  return (
    <div className="grid grid-cols-[repeat(auto-fill,minmax(120px,1fr))] gap-2">
      <AnimatePresence mode="popLayout">
        {cards.map((card, i) => (
          <CardView key={card.id} card={card} now={now} index={i} />
        ))}
      </AnimatePresence>
    </div>
  );
}
