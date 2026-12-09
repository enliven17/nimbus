import { ExternalLink, Navigation } from "lucide-react";
import { cardFacts, domain, safeUrl } from "../../lib/cards";
import { native, type Card } from "../../native";
import Facts from "./Facts";

/** Address and a Directions button. */
export function PlaceBody({ card }: { card: Card }) {
  const url = safeUrl(card.url);
  return (
    <div className="pr-12">
      {card.subtitle && <p className="line-clamp-2 text-[14px] leading-snug text-ink-soft">{card.subtitle}</p>}
      {url && (
        <button onClick={() => { native.haptic(); native.openUrl(url); }}
          className="relative z-10 mt-2 flex h-9 items-center gap-1.5 rounded-full bg-ink px-3.5 text-[13px] font-medium text-paper active:scale-95">
          <Navigation className="h-3.5 w-3.5" strokeWidth={2.2} />
          Directions
        </button>
      )}
    </div>
  );
}

export function NoteBody({ card }: { card: Card }) {
  return (
    <div className="pr-12">
      {card.subtitle && <p className="truncate text-[13px] font-medium">{card.subtitle}</p>}
      <p className="line-clamp-4 whitespace-pre-line text-[13px] leading-[18px] text-ink-soft">{card.body}</p>
    </div>
  );
}

export function LinkBody({ card }: { card: Card }) {
  return (
    <div className="pr-12">
      {card.subtitle && <p className="line-clamp-2 text-[15px] leading-snug">{card.subtitle}</p>}
      <p className="mt-1 flex items-center gap-1 text-[12px] text-accent-deep">
        <ExternalLink className="h-3 w-3" strokeWidth={2.2} />
        <span className="truncate">{domain(card.url)}</span>
      </p>
    </div>
  );
}

/** Also used for music cards, which have no extra fields. */
export function GenericBody({ card }: { card: Card }) {
  const facts = cardFacts(card);
  return (
    <div className="pr-12">
      {card.subtitle && <p className="line-clamp-2 text-[19px] leading-tight tracking-[-0.01em]">{card.subtitle}</p>}
      {card.body && <p className="mt-1 line-clamp-2 whitespace-pre-line text-[12px] text-ink-soft">{card.body}</p>}
      {facts.length > 0 && <div className="mt-1"><Facts facts={facts} max={2} /></div>}
    </div>
  );
}
