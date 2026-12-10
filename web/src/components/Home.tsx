import { AnimatePresence, m } from "motion/react";
import { LayoutGrid, Settings2 } from "lucide-react";
import { memo, useEffect, useRef, useState } from "react";
import type { HeadlineContext } from "../lib/headlines";
import { classifySwipe, inVerticalScroller } from "../lib/gesture";
import { useNotifications } from "../lib/live";
import { spring } from "../lib/motion";
import { usePrefs } from "../lib/prefs";
import { usePress } from "../lib/usePress";
import { native, type App, type Card } from "../native";
import { useNow } from "../useOrb";
import CardView from "./cards/CardView";
import ControlCard from "./home/ControlCard";
import Dock from "./home/Dock";
import Headline from "./home/Headline";
import { cardIcon, timeAgo } from "./icons";
import Sheet from "./Sheet";
import NotificationStack from "./widgets/Notifications";
import Widgets from "./widgets/Widgets";
import type { AgentView } from "../lib/agents";

interface Props {
  cards: Card[];
  apps: App[] | null;
  running: boolean;
  failed: boolean;
  steps: number;
  claude: boolean;
  seed: number;
  chatOpen: boolean;
  headline: Omit<HeadlineContext, "name" | "hour" | "weekend" | "cards" | "running">;
  onApps: (keyboard: boolean) => void;
  onTerminal: () => void;
  onSettings: () => void;
  onOpenRun: () => void;
  onAgent: (v: AgentView) => void;
  covered: boolean;
  /** Focus the prompt input (must run inside the gesture so Android shows the keyboard). */
  onFocusPrompt: () => void;
}

export default function Home(p: Props) {
  const now = useNow();
  const { widgets } = usePrefs();
  const [showAllNotifications, setShowAllNotifications] = useState(false);
  const [pinned, setPinned] = useState(false);
  const swipe = useRef<{ x: number; y: number } | null>(null);
  const showNotifs = widgets.some((w) => w.id === "notifications" && w.on);
  const showTerminal = widgets.some((w) => w.id === "terminal" && w.on);
  const { access, list: notifications } = useNotifications();
  const canExpand = showNotifs && access && notifications.length > 1;
  const expanded = canExpand && showAllNotifications;
  useEffect(() => {
    setShowAllNotifications(false);
  }, [p.seed, canExpand]);

  return (
    <div
      data-home-swipe={expanded || pinned ? undefined : ""}
      className="pt-safe relative flex h-full flex-col overflow-hidden px-[clamp(12px,4vw,32px)]"
      onTouchStart={(e) => {
        const t = e.touches[0];
        swipe.current = e.touches.length === 1 && !inVerticalScroller(e.target) ? { x: t.clientX, y: t.clientY } : null;
      }}
      onTouchEnd={(e) => {
        const s = swipe.current;
        swipe.current = null;
        const t = e.changedTouches[0];
        if (!s || !t || expanded || (e.target as HTMLElement).closest("input,textarea")) return;
        const dir = classifySwipe(s, { x: t.clientX, y: t.clientY }, window.innerWidth);
        // Vertical shortcuts yield to scrolling when home has more content than fits.
        if (dir === "up") p.onFocusPrompt();
        else if (dir === "down") native.expandNotifications();
      }}
    >
      <TopBar count={p.cards.length} onApps={p.onApps} onTerminal={p.onTerminal} onSettings={p.onSettings} onPinned={() => setPinned(true)} />

      <div className="no-scrollbar mt-3 min-h-0 flex-1 overflow-y-auto overscroll-contain">
        <div className="flex min-h-full flex-col gap-3 tab:landscape:flex-row-reverse tab:landscape:gap-8">
        <section className="flex flex-1 flex-col">
          {showNotifs && access && <NotificationStack list={notifications} now={now.getTime()} expanded={expanded} onExpand={setShowAllNotifications} />}
          {!expanded && (
            <>
              {!showNotifs && p.cards[0] && <AnimatePresence mode="popLayout"><Latest key={p.cards[0].id} card={p.cards[0]} now={now.getTime()} /></AnimatePresence>}
              <div className="min-h-3 flex-1" />
              <Headline seed={p.seed} ctx={{ ...p.headline, hour: now.getHours(), weekend: [0, 6].includes(now.getDay()), cards: p.cards.length, running: p.running }} />
            </>
          )}
        </section>

        <section className="glass flex shrink-0 flex-col gap-2 rounded-t-[30px] px-2 pt-2 empty:hidden tab:landscape:w-1/2 tab:landscape:self-end">
          {!p.chatOpen && <ControlCard />}
          <Widgets now={now} running={p.running} failed={p.failed} steps={p.steps} claude={p.claude} onOpenRun={p.onOpenRun} onAgent={p.onAgent} covered={p.covered} />
        </section>
        </div>
      </div>
      <div className="glass relative shrink-0 rounded-b-[28px] p-1.5 tab:landscape:w-1/2">
        <Dock apps={p.apps} onTerminal={showTerminal ? p.onTerminal : undefined} />
      </div>

      {/* room for the prompt bar (70px tall with its padding) plus a gap equal to the side margin */}
      <div className="shrink-0" style={{ height: "calc(70px + var(--sab) + clamp(12px, 4vw, 32px))" }} />

      <Sheet open={pinned} onClose={() => setPinned(false)} scrim label="Pinned" header={<h2 className="px-5 pb-2 pt-3 text-[20px] tracking-[-0.02em]">Pinned</h2>}>
        <div className="no-scrollbar grid grid-cols-[repeat(auto-fill,minmax(140px,1fr))] gap-2 overflow-y-auto px-4" style={{ paddingBottom: "calc(var(--sab) + 20px)" }}>
          <AnimatePresence mode="popLayout">
            {p.cards.map((card, i) => <CardView key={card.id} card={card} now={now.getTime()} index={i} />)}
          </AnimatePresence>
          {p.cards.length === 0 && <p className="col-span-full py-8 text-center text-[14px] text-ink-soft">Nothing pinned right now</p>}
        </div>
      </Sheet>
    </div>
  );
}

interface TopBarProps {
  count: number;
  onApps: (keyboard: boolean) => void;
  onTerminal: () => void;
  onSettings: () => void;
  onPinned: () => void;
}

const TopBar = memo(function TopBar({ count, onApps, onTerminal, onSettings, onPinned }: TopBarProps) {
  const press = usePress({
    onTap: (keyboard) => { native.haptic(); onApps(keyboard); },
    onLong: () => { native.haptic("long"); onTerminal(); },
  });
  return (
    <div className="flex shrink-0 items-center justify-between">
      <m.button whileTap={{ scale: 0.97 }} {...press} data-apps-trigger aria-haspopup="dialog" aria-label="Apps. Long press for Terminal" className="relative flex h-12 items-center gap-2 rounded-full pl-3 pr-4 text-[14px] font-medium">
        <span className="glass absolute inset-0 rounded-full" />
        <LayoutGrid className="relative h-4 w-4" strokeWidth={1.8} />
        <span className="relative">Apps</span>
      </m.button>
      <div className="flex items-center gap-2">
        <m.button whileTap={{ scale: 0.97 }} onClick={() => { native.haptic(); onSettings(); }} className="glass grid h-12 w-12 place-items-center rounded-full" aria-label="Settings">
          <Settings2 className="h-[18px] w-[18px]" strokeWidth={1.8} />
        </m.button>
        {count > 0 && (
          <m.button whileTap={{ scale: 0.97 }} onClick={() => { native.haptic(); onPinned(); }} className="glass grid h-12 min-w-12 place-items-center rounded-full px-3 text-[14px] font-medium" aria-label={`${count} pinned. Show them`}>
            {count}
          </m.button>
        )}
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
