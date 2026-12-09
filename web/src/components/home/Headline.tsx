import { m } from "motion/react";
import { X } from "lucide-react";
import { useMemo, useState } from "react";
import { APP_NAME } from "../../brand";
import { headline, type HeadlineContext } from "../../lib/headlines";
import { spring } from "../../lib/motion";
import { setPrefs, usePrefs } from "../../lib/prefs";

/** Big friendly line plus a personal greeting; the seed changes each time home comes back into view. */
export default function Headline({ ctx, seed }: { ctx: Omit<HeadlineContext, "name">; seed: number }) {
  const { name, nameAsked } = usePrefs();
  // Freeze the words for this visit so ticking clocks or battery do not reshuffle them mid-glance
  const words = useMemo(() => headline({ ...ctx, name }, seed), [seed, name, ctx.running, ctx.cards, ctx.artist, ctx.provider, ctx.botLines]);
  return (
    <div className="px-1">
      <m.h1 key={words.title} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={spring}
        className="text-[clamp(32px,9.5vw,52px)] font-normal leading-[1.05] tracking-[-0.03em]">
        {words.title}
      </m.h1>
      <p className="mt-1 text-[15px] text-ink-soft">{words.line}</p>
      {!name && !nameAsked && <NamePrompt />}
    </div>
  );
}

function NamePrompt() {
  const [value, setValue] = useState("");
  const save = () => setPrefs({ name: value.trim().slice(0, 40), nameAsked: true });
  return (
    <form onSubmit={(e) => { e.preventDefault(); save(); }} className="mt-3 flex items-center gap-2 rounded-full bg-surface/75 py-1.5 pl-4 pr-1.5">
      <input value={value} onChange={(e) => setValue(e.target.value)} placeholder={`What should ${APP_NAME} call you?`} aria-label="Your name" autoComplete="given-name"
        className="min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:text-ink-faint" />
      {value.trim() ? (
        <button type="submit" className="h-9 rounded-full bg-ink px-4 text-[13px] font-medium text-paper">Save</button>
      ) : (
        <button type="button" onClick={() => setPrefs({ nameAsked: true })} aria-label="Not now" className="grid h-9 w-9 place-items-center rounded-full text-ink-soft">
          <X className="h-4 w-4" />
        </button>
      )}
    </form>
  );
}
