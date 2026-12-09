import { AnimatePresence, motion } from "motion/react";
import { CheckCircle2, ChevronDown, Loader2, RotateCcw, XCircle } from "lucide-react";
import { useEffect, useRef } from "react";
import { describe, type Run, type Step } from "../run";

interface Props {
  open: boolean;
  runs: Run[];
  onClose: () => void;
  onNewChat: () => void;
}

/** The conversation: each prompt, the steps the agent took on the phone, and its reply. */
export default function AgentSheet({ open, runs, onClose, onNewChat }: Props) {
  const scroller = useRef<HTMLDivElement>(null);
  const last = runs[runs.length - 1];

  useEffect(() => {
    const el = scroller.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  }, [last?.text, last?.steps.length, runs.length, open]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="sheet"
          initial={{ y: "100%" }}
          animate={{ y: 0 }}
          exit={{ y: "100%" }}
          transition={{ type: "spring", stiffness: 300, damping: 34 }}
          drag="y"
          dragConstraints={{ top: 0, bottom: 0 }}
          dragElastic={{ top: 0, bottom: 0.6 }}
          onDragEnd={(_, info) => {
            if (info.offset.y > 120 || info.velocity.y > 600) onClose();
          }}
          className="glass-strong fixed inset-x-0 bottom-0 top-0 z-30 flex flex-col rounded-t-[32px]"
          style={{ paddingTop: "calc(var(--sat) + 6px)" }}
        >
          <div className="mx-auto mt-1 h-1 w-10 rounded-full bg-ink/15" />
          <div className="flex items-center justify-between px-4 pb-2 pt-2">
            <button onClick={onClose} className="grid h-10 w-10 place-items-center rounded-full bg-white/70" aria-label="Close">
              <ChevronDown className="h-5 w-5" />
            </button>
            <p className="text-[15px] font-medium">Orb</p>
            <button onClick={onNewChat} className="flex h-10 items-center gap-1.5 rounded-full bg-white/70 px-3.5 text-[13px] font-medium" aria-label="New conversation">
              <RotateCcw className="h-3.5 w-3.5" />
              New
            </button>
          </div>

          <div ref={scroller} className="no-scrollbar flex-1 overflow-y-auto px-4" onPointerDownCapture={(e) => e.stopPropagation()}>
            {runs.length === 0 && (
              <p className="mt-16 text-center text-[15px] text-ink-soft">Ask below. Orb can open apps, set alarms, plan your day and more.</p>
            )}
            {runs.map((run, i) => (
              <RunView key={i} run={run} />
            ))}
            <div style={{ height: "calc(110px + var(--sab))" }} />
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function RunView({ run }: { run: Run }) {
  const working = run.status === "working";
  return (
    <div className="py-3">
      {run.prompt && (
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="ml-auto w-fit max-w-[85%] rounded-[22px] rounded-br-[8px] bg-ink px-4 py-2.5 text-[15px] leading-snug text-white">
          {run.prompt}
        </motion.div>
      )}

      {run.steps.length > 0 && <Steps steps={run.steps} />}

      <div className="mt-3 text-[16px] leading-relaxed">
        {run.text ? (
          <p className={`whitespace-pre-wrap ${working ? "caret" : ""}`}>{run.text}</p>
        ) : working && run.steps.length === 0 ? (
          <Thinking />
        ) : null}
        {run.status === "error" && (
          <p className="mt-2 rounded-2xl bg-[#ffe1d6] px-3.5 py-2.5 text-[14px] text-[#9a3a1c]">{run.error}</p>
        )}
      </div>
    </div>
  );
}

function Steps({ steps }: { steps: Step[] }) {
  return (
    <div className="mt-3 rounded-[22px] bg-white/70 p-3">
      <div className="space-y-2">
        <AnimatePresence initial={false}>
          {steps.map((s) => (
            <motion.div key={s.id} initial={{ opacity: 0, x: -6 }} animate={{ opacity: 1, x: 0 }} className="flex items-center gap-2.5 text-[14px]">
              {s.status === "ok" ? (
                <CheckCircle2 className="h-4 w-4 shrink-0 text-coral" />
              ) : s.status === "error" ? (
                <XCircle className="h-4 w-4 shrink-0 text-ink-faint" />
              ) : (
                <Loader2 className="h-4 w-4 shrink-0 animate-spin text-coral" />
              )}
              <span className={s.status === "running" ? "text-ink" : "text-ink-soft"}>{describe(s)}</span>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </div>
  );
}

function Thinking() {
  return (
    <div className="flex items-center gap-1.5 py-2" aria-label="Thinking">
      {[0, 1, 2].map((i) => (
        <motion.span key={i} className="h-2 w-2 rounded-full bg-coral" animate={{ opacity: [0.25, 1, 0.25], y: [0, -3, 0] }} transition={{ duration: 1, repeat: Infinity, delay: i * 0.15 }} />
      ))}
    </div>
  );
}
