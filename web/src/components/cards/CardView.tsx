import { m } from "motion/react";
import { Check } from "lucide-react";
import { forwardRef } from "react";
import { cardKind, safeUrl, type CardKind } from "../../lib/cards";
import { spring } from "../../lib/motion";
import { native, type Card } from "../../native";
import { cardIcon, timeAgo } from "../icons";
import ListBody from "./ListBody";
import { GenericBody, LinkBody, NoteBody, PlaceBody } from "./Simple";
import Travel from "./Travel";
import { EventBody, ReminderBody } from "./When";

const WIDE: CardKind[] = ["travel", "list", "event", "place", "note"];

function Body({ kind, card, now }: { kind: CardKind; card: Card; now: number }) {
  switch (kind) {
    case "travel": return <Travel card={card} />;
    case "event": return <EventBody card={card} now={now} />;
    case "reminder": return <ReminderBody card={card} now={now} />;
    case "list": return <ListBody card={card} />;
    case "place": return <PlaceBody card={card} />;
    case "note": return <NoteBody card={card} />;
    case "link": return <LinkBody card={card} />;
    default: return <GenericBody card={card} />;
  }
}

/** One pinned card: tap opens its link, the check removes it. */
const CardView = forwardRef<HTMLElement, { card: Card; now: number; index: number }>(function CardView({ card, now, index }, ref) {
  const kind = cardKind(card);
  const Icon = cardIcon(card.icon);
  const url = safeUrl(card.url);
  const done = () => {
    native.haptic("confirm");
    native.removeCard(card.id);
  };
  return (
    <m.article
      ref={ref}
      layout
      initial={{ opacity: 0, scale: 0.92, y: 8 }}
      animate={{ opacity: 1, scale: 1, y: 0, transition: { ...spring, delay: Math.min(index, 4) * 0.04 } }}
      exit={{ opacity: 0, scale: 0.85, transition: { duration: 0.18 } }}
      transition={spring}
      className={`relative flex h-[188px] shrink-0 snap-start flex-col rounded-[24px] bg-surface/80 p-3.5 ${WIDE.includes(kind) ? "w-[78%]" : "w-[calc(50%-4px)]"}`}
    >
      {url && <button onClick={() => { native.haptic(); native.openUrl(url); }} aria-label={`Open ${card.title}`} className="absolute inset-0 rounded-[24px] active:bg-ink/5" />}
      <header className="pointer-events-none relative flex items-start gap-2">
        <span className="grid h-7 w-7 shrink-0 place-items-center rounded-[10px] bg-accent/10">
          <Icon className="h-4 w-4 text-accent-deep" strokeWidth={1.9} />
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="line-clamp-1 text-[14px] font-medium leading-tight">{card.title}</h3>
          <p className="text-[11px] text-ink-faint">{timeAgo(card.time, now)}</p>
        </div>
      </header>
      <div className={`relative mt-auto ${kind === "place" ? "" : "pointer-events-none"}`}>
        <Body kind={kind} card={card} now={now} />
      </div>
      <m.button whileTap={{ scale: 0.88 }} onClick={done} aria-label={`Done with ${card.title}`}
        className="absolute bottom-3 right-3 z-10 grid h-10 w-10 place-items-center rounded-full bg-accent text-white shadow-[0_8px_18px_-8px_rgb(var(--accent-deep)/0.9)]">
        <Check className="h-[18px] w-[18px]" strokeWidth={2.2} />
      </m.button>
    </m.article>
  );
});

export default CardView;
