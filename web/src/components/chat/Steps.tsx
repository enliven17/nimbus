import { AnimatePresence, m } from "motion/react";
import { Check, ChevronDown, LoaderCircle, X } from "lucide-react";
import { useState } from "react";
import { describe, type Step } from "../../run";

/**
 * What the AI did on the phone, folded into one quiet row: the live step while working,
 * "Used 3 phone actions" after. Labels come from describe(), never message bodies or tool JSON.
 */
/** `thinking`: working with nothing to show yet, so a "Thinking" line stands in. */
export default function Steps({ steps, working, thinking }: { steps: Step[]; working: boolean; thinking: boolean }) {
  const [open, setOpen] = useState(false);
  const current = working ? [...steps].reverse().find((s) => s.status === "running") : undefined;
  const failed = steps.filter((s) => s.status === "error").length;

  if (!steps.length) return thinking ? <Shimmer text="Thinking" /> : null;
  const summary = `Used ${steps.length} phone action${steps.length === 1 ? "" : "s"}${failed ? `, ${failed} failed` : ""}`;

  return (
    <div className="text-[14px] text-ink-soft">
      <button onClick={() => setOpen((o) => !o)} aria-expanded={open} className="-ml-1 flex min-h-8 max-w-full items-center gap-1.5 rounded-full px-1 active:bg-ink/5">
        {current ? (
          <>
            <LoaderCircle className="h-3.5 w-3.5 shrink-0 animate-spin" />
            <Shimmer text={describe(current, true)} inline />
          </>
        ) : (
          <span className="truncate">{thinking ? "Working on your phone" : summary}</span>
        )}
        <ChevronDown className={`h-3.5 w-3.5 shrink-0 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <m.ul initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
            {steps.map((s) => (
              <li key={s.id} className="flex items-center gap-2 py-1 pl-1">
                <StatusIcon status={s.status} />
                <span className={`truncate ${s.status === "error" ? "text-accent-deep" : ""}`}>{describe(s, s.status === "running")}</span>
                {s.status === "error" && <span className="sr-only">failed</span>}
              </li>
            ))}
          </m.ul>
        )}
      </AnimatePresence>
    </div>
  );
}

function StatusIcon({ status }: { status: Step["status"] }) {
  if (status === "running") return <LoaderCircle className="h-3.5 w-3.5 shrink-0 animate-spin" />;
  if (status === "error") return <X className="h-3.5 w-3.5 shrink-0 text-accent-deep" />;
  return <Check className="h-3.5 w-3.5 shrink-0 text-ink-faint" />;
}

/** A single line with a light sweeping across it, for "still working". */
export function Shimmer({ text, inline = false }: { text: string; inline?: boolean }) {
  return (
    <span className={`shimmer-text truncate ${inline ? "" : "block py-1 text-[14px]"}`} role="status">
      {text}…
    </span>
  );
}
