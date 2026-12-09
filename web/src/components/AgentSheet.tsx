import { AnimatePresence, m } from "motion/react";
import { ArrowDown, CheckCircle2, ChevronDown, Loader2, RotateCcw, VolumeX, XCircle } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { APP_NAME } from "../brand";
import { native } from "../native";
import { describe, type Run, type Step } from "../run";
import Reply from "./chat/Reply";
import BotAvatar from "./bots/BotAvatar";
import { useMood } from "./bots/useMood";
import type { Bot } from "../lib/bots";
import Sheet from "./Sheet";

interface Props {
  open: boolean;
  runs: Run[];
  speaking: boolean;
  onClose: () => void;
  onNewChat: () => void;
  /** Active Nimbus Bot, null for plain Nimbus. */
  bot: Bot | null;
  /** False while another layer covers the sheet, so the face holds still. */
  live: boolean;
  onPickBot: () => void;
}

/** Older turns stay in the session but leave the DOM, so a long chat does not grow the page forever. */
const MAX_TURNS = 40;

/** The conversation: each prompt, the steps the AI took on the phone, and its reply. */
export default function AgentSheet({ open, runs, speaking, onClose, onNewChat, bot, live, onPickBot }: Props) {
  const scroller = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  // Follows the reply as it grows, until the user scrolls up to read; scrolling back down re-attaches
  const [stuck, setStuck] = useState(true);
  const stuckRef = useRef(true);
  stuckRef.current = stuck;
  // Runs that were already finished when the sheet first mounted show instantly
  const [settled, setSettled] = useState(() => runs.filter((r) => r.status !== "working").length);
  if (runs.length === 0 && settled !== 0) setSettled(0);

  useEffect(() => {
    const el = scroller.current;
    const inner = content.current;
    if (!el || !inner) return;
    const ro = new ResizeObserver(() => { if (stuckRef.current) el.scrollTop = el.scrollHeight; });
    ro.observe(inner);
    return () => ro.disconnect();
  }, []);
  useEffect(() => { if (open) setStuck(true); }, [open, runs.length]);

  const onScroll = () => {
    const el = scroller.current;
    if (el) setStuck(el.scrollHeight - el.scrollTop - el.clientHeight < 48);
  };
  const jump = () => {
    const el = scroller.current;
    el?.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
    setStuck(true);
  };

  const mood = useMood(runs[runs.length - 1]);

  const header = (
    <div className="flex items-center justify-between px-4 pb-2 pt-2">
      <button onClick={onClose} className="grid h-10 w-10 place-items-center rounded-full bg-surface/70" aria-label="Close">
        <ChevronDown className="h-5 w-5" />
      </button>
      <button onClick={onPickBot} aria-label={`Talking to ${bot?.name ?? APP_NAME}. Change bot`} className="flex min-w-0 items-center gap-2 rounded-full py-1 pl-1 pr-3 active:bg-ink/5">
        {bot && <BotAvatar bot={bot} mood={mood} size={9} live={open && live} />}
        <h2 className="truncate text-[15px] font-medium">{bot?.name ?? APP_NAME}</h2>
        <ChevronDown className="h-3.5 w-3.5 shrink-0 text-ink-faint" />
      </button>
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
      <div ref={scroller} onScroll={onScroll} className="no-scrollbar flex-1 overflow-y-auto overscroll-contain px-4">
        <div ref={content} className="mx-auto max-w-[720px]">
        {runs.length === 0 && (
            <p className="mt-16 text-center text-[15px] text-ink-soft">
              {bot ? `Say hi to ${bot.name}. ${bot.vibe}.` : "Ask below. Your AI can open apps, set alarms, plan your day and more."}
            </p>
          )}
          {runs.slice(-MAX_TURNS).map((run, i, shown) => {
            const at = runs.length - shown.length + i;
            return <RunView key={at} run={run} instant={at < settled} />;
          })}
          <div style={{ height: "calc(110px + var(--sab))" }} />
        </div>
      </div>
      <AnimatePresence>
        {!stuck && (
          <m.button initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 8 }} onClick={jump} aria-label="Jump to latest"
            className="absolute left-1/2 grid h-10 w-10 -translate-x-1/2 place-items-center rounded-full bg-ink text-paper" style={{ bottom: "calc(var(--sab) + 96px)" }}>
            <ArrowDown className="h-4 w-4" />
          </m.button>
        )}
      </AnimatePresence>
    </Sheet>
  );
}

function RunView({ run, instant }: { run: Run; instant: boolean }) {
  const working = run.status === "working";
  return (
    <div className="py-3">
      {run.prompt && (
        <m.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="ml-auto w-fit max-w-[85%] rounded-[22px] rounded-br-[8px] bg-ink px-4 py-2.5 text-[15px] leading-snug text-paper">
          {run.prompt}
        </m.div>
      )}

      {run.steps.length > 0 && <Steps steps={run.steps} />}

      <div className="mt-3" aria-live="polite">
        {run.text ? (
          <Reply text={run.text} streaming={working} instant={instant} />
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
