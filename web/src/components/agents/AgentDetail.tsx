import { AnimatePresence, m } from "motion/react";
import { ChevronDown, LoaderCircle, Pencil, Play, Trash2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { describeSchedule } from "../../lib/agents";
import { relativeTime } from "../../lib/cards";
import { chatDate } from "../../lib/history";
import { parseMarkdown } from "../../lib/markdown";
import { native, type AgentReport, type UserAgent } from "../../native";
import BotAvatar from "../bots/BotAvatar";
import Markdown from "../chat/Markdown";
import { Toggle } from "../settings/ui";
import { faceFor } from "./AgentsRow";

const at = (ms: number) => new Date(ms).toLocaleTimeString("en-GB", { hour: "numeric", minute: "2-digit" });

/** One agent: when it runs, controls, its latest report and the earlier ones folded by date. */
export default function AgentDetail({ a, live, onEdit, onClose }: { a: UserAgent; live: boolean; onEdit: () => void; onClose: () => void }) {
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [latest, ...earlier] = a.history;
  const now = Date.now();

  useEffect(() => {
    if (a.unread) native.agentSeen(a.id);
  }, [a.id, a.unread]);

  const next = a.paused ? "Paused" : a.next ? `Next run ${relativeTime(a.next, now)}` : "No run planned";
  const remove = () => {
    if (!confirmDelete) return setConfirmDelete(true);
    native.haptic("reject");
    native.removeAgent(a.id);
    onClose();
  };

  return (
    <div className="mx-auto max-w-[720px] px-4 pb-[calc(var(--sab)+24px)]">
      <div className="flex items-center gap-3">
        <span className="grid h-14 w-14 shrink-0 place-items-center rounded-[20px] bg-ink/[0.05]">
          <BotAvatar bot={faceFor(a.avatar)} size={9} live={live && a.running} mood={a.running ? "thinking" : "idle"} />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-[20px] font-medium tracking-[-0.01em]">{a.name}</h2>
          <p className="text-[13px] text-ink-soft">{describeSchedule(a.schedule)}</p>
          <p className="text-[13px] text-ink-faint">{a.running ? "Working on it now" : next}</p>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <button onClick={() => { native.haptic("confirm"); native.runAgent(a.id); }} disabled={a.running}
          className="flex h-10 items-center gap-1.5 rounded-full bg-ink px-4 text-[14px] font-medium text-paper disabled:opacity-50">
          {a.running ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
          {a.running ? "Running" : "Run now"}
        </button>
        <button onClick={() => { native.haptic(); onEdit(); }} className="flex h-10 items-center gap-1.5 rounded-full bg-ink/5 px-4 text-[14px]">
          <Pencil className="h-4 w-4" /> Edit
        </button>
        <button onClick={remove} onBlur={() => setConfirmDelete(false)}
          className={`flex h-10 items-center gap-1.5 rounded-full px-4 text-[14px] ${confirmDelete ? "bg-accent text-white" : "bg-ink/5"}`}>
          <Trash2 className="h-4 w-4" /> {confirmDelete ? "Tap again to delete" : "Delete"}
        </button>
        <label className="ml-auto flex items-center gap-2 text-[14px] text-ink-soft">
          On schedule
          <Toggle on={!a.paused} label="On schedule" onChange={(on) => { native.haptic(); native.pauseAgent(a.id, !on); }} />
        </label>
      </div>

      <div className="mt-6">
        {latest ? <Report r={latest} now={now} open /> : (
          <p className="py-8 text-center text-[15px] text-ink-soft">No reports yet. It reports here after each run, or tap Run now.</p>
        )}
        {earlier.length > 0 && <p className="mb-1 mt-6 text-[13px] font-medium text-ink-soft">Earlier</p>}
        {earlier.map((r) => <Report key={r.at} r={r} now={now} />)}
      </div>
    </div>
  );
}

function Report({ r, now, open: initial = false }: { r: AgentReport; now: number; open?: boolean }) {
  const [open, setOpen] = useState(initial);
  const blocks = useMemo(() => (open ? parseMarkdown(r.text) : []), [open, r.text]);
  const when = `${chatDate(r.at, now)}, ${at(r.at)}`;
  return (
    <section className="border-t border-ink/[0.07] py-2 first:border-t-0">
      <button onClick={() => setOpen(!open)} aria-expanded={open} className="flex w-full items-center gap-2 py-2 text-left">
        <span className="min-w-0 flex-1">
          <span className="block text-[13px] text-ink-faint">{when}{r.ok ? "" : ", did not finish"}</span>
          {!open && <span className="block truncate text-[15px]">{r.text.replace(/[*#_`>[\]]/g, "").split("\n")[0]}</span>}
        </span>
        <ChevronDown className={`h-4 w-4 shrink-0 text-ink-faint transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <m.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
            <div className={`select-text pb-2 text-[16px] leading-relaxed ${r.ok ? "" : "text-ink-soft"}`}>
              <Markdown blocks={blocks} from={Infinity} />
            </div>
          </m.div>
        )}
      </AnimatePresence>
    </section>
  );
}
