import { parseWhen, relativeTime } from "../../lib/cards";
import type { Card } from "../../native";

const time = (d: Date) => d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

/** Date tile, time and place. */
export function EventBody({ card, now }: { card: Card; now: number }) {
  const d = parseWhen(card.when);
  return (
    <div className="flex items-end gap-3 pr-12">
      {d && (
        <div className="grid h-[58px] w-[52px] shrink-0 place-items-center rounded-[16px] bg-accent/10 py-1 text-accent-deep">
          <span className="text-[11px] font-medium leading-none">{d.toLocaleDateString([], { month: "short" })}</span>
          <span className="text-[24px] font-medium leading-none tracking-[-0.02em]">{d.getDate()}</span>
        </div>
      )}
      <div className="min-w-0">
        {d && <p className="text-[19px] leading-tight tracking-[-0.01em]">{`${d.toLocaleDateString([], { weekday: "short" })} ${time(d)}`}</p>}
        {card.subtitle && <p className="mt-0.5 line-clamp-2 text-[12px] text-ink-soft">{card.subtitle}</p>}
        {d && <p className="mt-0.5 text-[11px] text-ink-faint">{relativeTime(d.getTime(), now)}</p>}
      </div>
    </div>
  );
}

/** The time, big, and how far away it is. */
export function ReminderBody({ card, now }: { card: Card; now: number }) {
  const d = parseWhen(card.when);
  return (
    <div className="pr-12">
      <p className="text-[34px] font-normal leading-none tracking-[-0.03em]">{d ? time(d) : card.subtitle}</p>
      <p className="mt-1 text-[13px] text-accent-deep">{d ? relativeTime(d.getTime(), now) : card.body}</p>
    </div>
  );
}
