import { AnimatePresence, m } from "motion/react";
import { CheckCircle2, ChevronDown, Loader2, RotateCcw, VolumeX, XCircle } from "lucide-react";
import { useEffect, useRef } from "react";
import { APP_NAME } from "../brand";
import { native } from "../native";
import { describe, type Run, type Step } from "../run";
import Sheet from "./Sheet";

interface Props {
  open: boolean;
  runs: Run[];
  speaking: boolean;
  onClose: () => void;
  onNewChat: () => void;
}

/** The conversation: each prompt, the steps the AI took on the phone, and its reply. */
export default function AgentSheet({ open, runs, speaking, onClose, onNewChat }: Props) {
  const scroller = useRef<HTMLDivElement>(null);
  const last = runs[runs.length - 1];

  useEffect(() => {
    const el = scroller.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  }, [last?.text, last?.steps.length, runs.length, open]);

  const header = (
    <div className="flex items-center justify-between px-4 pb-2 pt-2">
      <button onClick={onClose} className="grid h-10 w-10 place-items-center rounded-full bg-surface/70" aria-label="Close">
        <ChevronDown className="h-5 w-5" />
      </button>
      <h2 className="text-[15px] font-medium">{APP_NAME}</h2>
      <div className="flex items-center gap-2">
        <AnimatePresence>
          {speaking && (
            <m.button initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.6, opacity: 0 }}
              onClick={() => { native.haptic(); native.stopSpeaking(); }} aria-label="Stop reading aloud"
              className="grid h-10 w-10 place-items-center rounded-full bg-accent text-white">
              <VolumeX className="h-[18px] w-[18px]" />
            </m.button>
          )}
        </AnimatePresence>
        <button onClick={onNewChat} className="flex h-10 items-center gap-1.5 rounded-full bg-surface/70 px-3.5 text-[13px] font-medium" aria-label="New conversation">
          <RotateCcw className="h-3.5 w-3.5" />
          New
        </button>
      </div>
    </div>
  );

  return (
    <Sheet open={open} onClose={onClose} header={header} full z="z-30" label="Conversation">
      <div ref={scroller} className="no-scrollbar flex-1 overflow-y-auto px-4">
        {runs.length === 0 && <p className="mt-16 text-center text-[15px] text-ink-soft">Ask below. Your AI can open apps, set alarms, plan your day and more.</p>}
        {runs.map((run, i) => (
          <RunView key={i} run={run} />
        ))}
        <div style={{ height: "calc(110px + var(--sab))" }} />
      </div>
    </Sheet>
  );
}

function RunView({ run }: { run: Run }) {
  const working = run.status === "working";
  return (
    <div className="py-3">
      {run.prompt && (
        <m.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="ml-auto w-fit max-w-[85%] rounded-[22px] rounded-br-[8px] bg-ink px-4 py-2.5 text-[15px] leading-snug text-paper">
          {run.prompt}
        </m.div>
      )}

      {run.steps.length > 0 && <Steps steps={run.steps} />}

      <div className="mt-3 text-[16px] leading-relaxed" aria-live="polite">
        {run.text ? (
          <p className={`whitespace-pre-wrap ${working ? "caret" : ""}`}>{run.text}</p>
        ) : working && run.steps.length === 0 ? (
          <Thinking />
        ) : null}
        {run.status === "error" && <p className="mt-2 rounded-2xl bg-accent/15 px-3.5 py-2.5 text-[14px] text-accent-deep">{run.error}</p>}
      </div>
    </div>
  );
}

function Steps({ steps }: { steps: Step[] }) {
  return (
    <div className="mt-3 rounded-[22px] bg-surface/70 p-3">
      <div className="space-y-2">
        <AnimatePresence initial={false}>
          {steps.map((s) => (
            <m.div key={s.id} initial={{ opacity: 0, x: -6 }} animate={{ opacity: 1, x: 0 }} className="flex items-center gap-2.5 text-[14px]">
              {s.status === "ok" ? (
                <CheckCircle2 className="h-4 w-4 shrink-0 text-accent" />
              ) : s.status === "error" ? (
                <XCircle className="h-4 w-4 shrink-0 text-ink-faint" />
              ) : (
                <Loader2 className="h-4 w-4 shrink-0 animate-spin text-accent" />
              )}
              <span className={s.status === "running" ? "text-ink" : "text-ink-soft"}>{describe(s)}</span>
            </m.div>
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
        <span key={i} className="dot h-2 w-2 rounded-full bg-accent" style={{ animationDelay: `${i * 0.15}s` }} />
      ))}
    </div>
  );
}
