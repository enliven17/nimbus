import { m } from "motion/react";
import { Check, Clock, X } from "lucide-react";
import type { Confirm } from "../../run";

/** "Send" style buttons settle as "Sent"; anything else as plain "Done". */
const yesWord = (button: string) => (/send/i.test(button) ? "Sent" : "Done");

const SETTLED = {
  yes: { icon: Check, text: (c: Confirm) => yesWord(c.button) },
  no: { icon: X, text: () => "Cancelled" },
  timeout: { icon: Clock, text: () => "No answer, nothing sent" },
} as const;

/** The agent's question inside the conversation. Answered, it stays in the history without buttons. */
export default function ConfirmInline({ c, onAnswer }: { c: Confirm; onAnswer: (id: string, ok: boolean) => void }) {
  const waiting = c.state === "waiting";
  const settled = c.state === "waiting" ? null : SETTLED[c.state];
  return (
    <m.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
      role={waiting ? "alertdialog" : "group"} aria-label={c.title}
      className={`my-3 rounded-[24px] border p-4 ${waiting ? "border-ink/10 bg-surface/70" : "border-ink/[0.07]"}`}>
      <p className="text-[16px] font-medium tracking-[-0.01em]">{c.title}</p>
      {c.rows.length > 0 && (
        <dl className="mt-2.5 space-y-1">
          {c.rows.map(([k, v]) => (
            <div key={k} className="flex gap-3 text-[14px]">
              <dt className="w-16 shrink-0 text-ink-soft">{k}</dt>
              <dd className="min-w-0 flex-1 break-words">{v}</dd>
            </div>
          ))}
        </dl>
      )}
      {c.text && <p className="mt-3 whitespace-pre-wrap break-words rounded-2xl bg-ink/5 px-3.5 py-2.5 text-[15px]">{c.text}</p>}
      {waiting ? (
        <div className="mt-4 flex justify-end gap-2">
          <button onClick={() => onAnswer(c.id, false)} className="h-10 rounded-full px-4 text-[15px] text-ink-soft active:bg-ink/5">Cancel</button>
          <button onClick={() => onAnswer(c.id, true)} className="h-10 rounded-full bg-ink px-5 text-[15px] font-medium text-paper">{c.button}</button>
        </div>
      ) : settled && (
        <p className="mt-3 flex items-center gap-1.5 text-[13px] text-ink-soft" role="status">
          <settled.icon className="h-3.5 w-3.5" />
          {settled.text(c)}
        </p>
      )}
    </m.div>
  );
}
