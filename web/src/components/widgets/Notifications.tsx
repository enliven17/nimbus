import { AnimatePresence, m } from "motion/react";
import { useState } from "react";
import { useNotifications } from "../../lib/live";
import { spring } from "../../lib/motion";
import { native, type PhoneNotification } from "../../native";
import AppIcon from "../AppIcon";
import { timeAgo } from "../icons";

const SHOWN = 3;

/** The latest notifications: tap opens, swipe left dismisses. */
export default function NotificationsWidget({ now }: { now: number }) {
  const { access, list } = useNotifications();
  const [all, setAll] = useState(false);
  if (!access || !list.length) return null;
  const shown = all ? list : list.slice(0, SHOWN);
  const more = list.length - SHOWN;

  return (
    <div className="rounded-[22px] bg-surface/75 p-1.5">
      <AnimatePresence initial={false}>
        {shown.map((n) => <Row key={n.key} n={n} now={now} />)}
      </AnimatePresence>
      {more > 0 && (
        <button onClick={() => { native.haptic(); setAll(!all); }} className="h-9 w-full rounded-[16px] text-[13px] text-ink-soft active:bg-ink/5">
          {all ? "Show less" : `+${more} more`}
        </button>
      )}
    </div>
  );
}

function Row({ n, now }: { n: PhoneNotification; now: number }) {
  return (
    <m.div layout initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0, x: -80 }} transition={spring} className="overflow-hidden">
      <m.button
        drag={n.clearable ? "x" : false}
        dragConstraints={{ left: 0, right: 0 }}
        dragElastic={{ left: 0.7, right: 0.05 }}
        onDragEnd={(_, info) => {
          if (info.offset.x < -90 || info.velocity.x < -600) {
            native.haptic("confirm");
            native.dismissNotification(n.key);
          }
        }}
        onClick={() => { native.haptic(); native.openNotification(n.key); }}
        aria-label={`${n.app}: ${n.title}. ${n.clearable ? "Swipe left to dismiss" : ""}`}
        className="flex w-full touch-pan-y items-start gap-3 rounded-[16px] p-2 text-left active:bg-ink/5"
      >
        <AppIcon app={{ label: n.app, pkg: n.pkg }} size={34} />
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline justify-between gap-2">
            <span className="truncate text-[14px] font-medium">{n.title || n.app}</span>
            <span className="shrink-0 text-[11px] text-ink-faint">{timeAgo(n.time, now)}</span>
          </span>
          {n.text && <span className="line-clamp-2 text-[13px] text-ink-soft">{n.text}</span>}
        </span>
      </m.button>
    </m.div>
  );
}
