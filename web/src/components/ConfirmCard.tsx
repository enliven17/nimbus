import { AnimatePresence, m } from "motion/react";
import { useEffect, useState } from "react";
import { native, on } from "../native";
import { spring } from "../lib/motion";

interface Ask {
  id: string;
  title: string;
  rows: [string, string][];
  text: string | null;
  button: string;
}

/** The agent waits on this before sending, calling or pressing a button that can't be undone. */
export default function ConfirmCard() {
  const [ask, setAsk] = useState<Ask | null>(null);

  useEffect(
    () =>
      on("confirm", (e: Partial<Ask> & { id: string; done?: boolean }) => {
        if (e.done) setAsk((a) => (a?.id === e.id ? null : a));
        else setAsk({ id: e.id, title: e.title ?? "Go ahead?", rows: e.rows ?? [], text: e.text ?? null, button: e.button ?? "Yes" });
      }),
    [],
  );

  const answer = (ok: boolean) => {
    if (!ask) return;
    native.haptic(ok ? "confirm" : "reject");
    native.confirmAnswer(ask.id, ok);
    setAsk(null);
  };

  return (
    <AnimatePresence>
      {ask && (
        <m.div key="scrim" className="fixed inset-0 z-[60] bg-black/30 backdrop-blur-[6px]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => answer(false)} />
      )}
      {ask && (
        <m.div
          key={ask.id}
          role="alertdialog"
          aria-label={ask.title}
          className="fixed inset-x-3 z-[61] mx-auto max-w-[520px] rounded-[30px] p-5"
          style={{ bottom: "calc(var(--sab) + 12px)", background: "var(--bg-1)" }}
          initial={{ y: 40, opacity: 0, scale: 0.97 }}
          animate={{ y: 0, opacity: 1, scale: 1 }}
          exit={{ y: 30, opacity: 0, scale: 0.98 }}
          transition={spring}
        >
          <p className="text-[19px] font-medium tracking-[-0.01em]">{ask.title}</p>
          {ask.rows.length > 0 && (
            <dl className="mt-3 space-y-1.5">
              {ask.rows.map(([k, v]) => (
                <div key={k} className="flex gap-3 text-[15px]">
                  <dt className="w-16 shrink-0 text-ink-soft">{k}</dt>
                  <dd className="min-w-0 flex-1 break-words">{v}</dd>
                </div>
              ))}
            </dl>
          )}
          {ask.text && <p className="mt-3 whitespace-pre-wrap break-words rounded-2xl bg-ink/5 px-4 py-3 text-[15px]">{ask.text}</p>}
          <div className="mt-5 flex justify-end gap-2">
            <button onClick={() => answer(false)} className="h-11 rounded-full px-5 text-[15px] text-ink-soft">Cancel</button>
            <button onClick={() => answer(true)} className="h-11 rounded-full bg-ink px-6 text-[15px] font-medium text-paper">{ask.button}</button>
          </div>
        </m.div>
      )}
    </AnimatePresence>
  );
}
