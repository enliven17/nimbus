import { Car, Plane, TrainFront } from "lucide-react";
import { cardFacts, route } from "../../lib/cards";
import type { Card } from "../../native";
import Facts from "./Facts";

const MODE = { train: TrainFront, car: Car } as const;
const TIME = /depart|arriv|time|boards?/i;

/** FROM, a dashed line with the vehicle on it, TO; then times and other facts. */
export default function Travel({ card }: { card: Card }) {
  const r = route(card);
  const Mode = MODE[card.icon as keyof typeof MODE] ?? Plane;
  const rest = r ? r.rest : cardFacts(card);
  const times = rest.filter((f) => TIME.test(f.label)).slice(0, 2);
  const others = rest.filter((f) => !times.includes(f));
  return (
    <div className="space-y-2">
      {r ? (
        <div className="flex items-center gap-2">
          <p className="max-w-[38%] truncate text-[22px] font-medium tracking-[-0.02em]">{r.from}</p>
          <div className="relative flex flex-1 items-center" aria-hidden>
            <span className="h-0 flex-1 border-t-2 border-dashed border-ink/20" />
            <Mode className="mx-1 h-4 w-4 shrink-0 text-accent" strokeWidth={2} />
            <span className="h-0 flex-1 border-t-2 border-dashed border-ink/20" />
          </div>
          <p className="max-w-[38%] truncate text-right text-[22px] font-medium tracking-[-0.02em]">{r.to}</p>
          <span className="sr-only">{`${r.from} to ${r.to}`}</span>
        </div>
      ) : (
        card.subtitle && <p className="line-clamp-2 text-[19px] leading-tight">{card.subtitle}</p>
      )}
      {times.length > 0 && (
        <div className="flex justify-between text-[12px]">
          {times.map((t) => (
            <span key={t.label}>
              <span className="text-ink-faint">{t.label} </span>
              <span className="font-medium">{t.value}</span>
            </span>
          ))}
        </div>
      )}
      <div className="pr-12">
        <Facts facts={others} max={2} />
      </div>
    </div>
  );
}
