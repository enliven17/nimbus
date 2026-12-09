import { cardItems } from "../../lib/cards";
import type { Card } from "../../native";

const SHOWN = 5;

export default function ListBody({ card }: { card: Card }) {
  const items = cardItems(card);
  const more = items.length - SHOWN;
  return (
    <div className="pr-12">
      <ul className="space-y-0.5 text-[13px] leading-[18px]">
        {items.slice(0, SHOWN).map((item, i) => (
          <li key={i} className="flex items-center gap-2">
            <span aria-hidden className="h-3.5 w-3.5 shrink-0 rounded-full border-[1.5px] border-ink/25" />
            <span className="truncate">{item}</span>
          </li>
        ))}
      </ul>
      {more > 0 && <p className="mt-0.5 text-[12px] text-ink-faint">{`+${more} more`}</p>}
    </div>
  );
}
