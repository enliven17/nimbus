import { AnimatePresence, m } from "motion/react";
import { forwardRef } from "react";
import { useNotifications } from "../../lib/live";
import { spring } from "../../lib/motion";
import { usePrefs } from "../../lib/prefs";
import { native, type PhoneNotification } from "../../native";
import AppIcon from "../AppIcon";
import { timeAgo } from "../icons";

/** How far each card behind the front one peeks out. */
const PEEK = 10;
const BEHIND = 2;

interface Props {
  now: number;
  expanded: boolean;
  onExpand: (v: boolean) => void;
}

/**
 * The latest notifications as a stack: newest in front, two peeking behind.
 * Tap the stack to fan it out into the full list; tap a card there to open it; swipe a card left to dismiss.
 */
export default function NotificationStack({ now, expanded, onExpand }: Props) {
  const { access, list } = useNotifications();
  // the stack stays mounted while access is on, so the very first notification animates in too
  if (!access) return null;
  const open = expanded && list.length > 1;
  const shown = open ? list : list.slice(0, BEHIND + 1);

  return (
    <m.div className={open ? "no-scrollbar flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto overscroll-contain" : "relative"}
      initial={false}
      animate={{ paddingBottom: open ? 0 : PEEK * Math.max(0, shown.length - 1) }}
      transition={spring}
      onClickCapture={(e) => {
        // collapsed with more than one: the first tap fans the stack out instead of opening the front card
        if (open || list.length < 2) return;
        e.stopPropagation();
        native.haptic();
        onExpand(true);
      }}>
      <AnimatePresence initial={false} mode="popLayout">
        {shown.map((n, i) => <StackCard key={n.key} n={n} now={now} depth={open ? 0 : i} />)}
      </AnimatePresence>
      {open && (
        <button onClick={() => { native.haptic(); onExpand(false); }} className="h-10 shrink-0 rounded-full text-[13px] text-ink-soft active:bg-ink/5">Show less</button>
      )}
      {!open && list.length > shown.length && <span className="sr-only">{`${list.length - shown.length} more`}</span>}
    </m.div>
  );
}

// forwardRef: AnimatePresence popLayout measures each card through its ref
const StackCard = forwardRef<HTMLDivElement, { n: PhoneNotification; now: number; depth: number }>(function StackCard({ n, now, depth }, ref) {
  const front = depth === 0;
  const { themedIcons: themed } = usePrefs();
  return (
    <m.div
      ref={ref}
      layout
      // a new card drops in from above while the old front slides back into the stack
      initial={{ opacity: 0, y: -28, scale: 0.96 }}
      animate={{ opacity: 1 - depth * 0.12, y: depth * PEEK, scale: 1 - depth * 0.05 }}
      exit={{ opacity: 0, scale: 0.92, transition: { duration: 0.2 } }}
      transition={spring}
      className={front ? "relative shrink-0" : "absolute inset-x-0 top-0"}
      style={{ zIndex: 10 - depth, transformOrigin: "50% 100%" }}
    >
      <m.button
        drag={front && n.clearable ? "x" : false}
        dragConstraints={{ left: 0, right: 0 }}
        dragElastic={{ left: 0.7, right: 0.05 }}
        onDragEnd={(_, info) => {
          if (info.offset.x < -90 || info.velocity.x < -600) {
            native.haptic("confirm");
            native.dismissNotification(n.key);
          }
        }}
        onClick={() => { native.haptic(); native.openNotification(n.key); }}
        tabIndex={front ? 0 : -1}
        aria-label={`${n.app}: ${n.title}${n.clearable ? ". Swipe left to dismiss" : ""}`}
        className="glass-strong flex w-full touch-pan-y items-center gap-3 rounded-[22px] border border-ink/[0.07] p-3 text-left"
      >
        <AppIcon app={{ label: n.app, pkg: n.pkg }} size={36} themed={themed} />
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline justify-between gap-2">
            <span className="truncate text-[14px] font-medium">{n.title || n.app}</span>
            <span className="shrink-0 text-[11px] text-ink-faint">{timeAgo(n.time, now)}</span>
          </span>
          {n.text && <span className="block truncate text-[13px] text-ink-soft">{n.text}</span>}
        </span>
      </m.button>
    </m.div>
  );
});
