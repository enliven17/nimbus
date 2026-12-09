import { Pause, Play, Trash2, Zap } from "lucide-react";
import { useState, type ReactNode } from "react";
import { useRoutines } from "../../lib/live";
import { toast } from "../../lib/toast";
import { native, type Routine } from "../../native";
import { Choice, Divider, Section } from "./ui";

type Repeat = "daily" | "weekdays";
const REPEATS: { id: Repeat; label: string }[] = [
  { id: "daily", label: "Every day" },
  { id: "weekdays", label: "Weekdays" },
];

export function nextLabel(r: Routine, now = Date.now()): string {
  if (r.paused) return "Paused";
  if (r.next === null) return "Done";
  const d = new Date(r.next);
  const time = d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  const days = Math.round((new Date(d).setHours(0, 0, 0, 0) - new Date(now).setHours(0, 0, 0, 0)) / 86_400_000);
  if (days === 0) return `Today ${time}`;
  if (days === 1) return `Tomorrow ${time}`;
  return `${d.toLocaleDateString([], { weekday: "short", day: "numeric", month: "short" })} ${time}`;
}

const field = "h-10 w-full rounded-full bg-ink/5 px-3.5 text-[14px] outline-none placeholder:text-ink-faint";

/** Prompts that run by themselves on a schedule; results show up as home cards. */
export default function RoutinesSection() {
  const routines = useRoutines();
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  const [time, setTime] = useState("08:00");
  const [repeat, setRepeat] = useState<Repeat>("daily");
  const [prompt, setPrompt] = useState("");
  const add = () => {
    const error = native.addRoutine(name || prompt.slice(0, 30), prompt, `${repeat} ${time}`);
    if (error) return toast(error);
    native.haptic("confirm");
    setAdding(false);
    setName("");
    setPrompt("");
  };
  return (
    <Section title="Routines">
      {routines.length === 0 && !adding && (
        <p className="px-4 pt-3 text-[13px] text-ink-soft">Things your AI does on its own, like "every morning at 8, sum up my notifications". The answer lands on your home screen.</p>
      )}
      {routines.map((r, i) => (
        <div key={r.id}>
          {i > 0 && <Divider />}
          <div className="flex items-center gap-2 px-4 py-3">
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[15px]">{r.name}</span>
              <span className="mt-0.5 block truncate text-[12px] text-ink-soft">{nextLabel(r)}</span>
            </span>
            <IconButton label="Run now" onClick={() => { native.runRoutine(r.id); toast("Running it now"); }}><Zap className="h-4 w-4" /></IconButton>
            {r.next !== null || r.paused ? (
              <IconButton label={r.paused ? "Resume" : "Pause"} onClick={() => native.pauseRoutine(r.id, !r.paused)}>
                {r.paused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
              </IconButton>
            ) : null}
            <IconButton label="Delete" onClick={() => native.removeRoutine(r.id)}><Trash2 className="h-4 w-4" /></IconButton>
          </div>
        </div>
      ))}
      {adding ? (
        <div className="space-y-2 p-4">
          <input value={name} onChange={(e) => setName(e.target.value.slice(0, 60))} placeholder="Name, like Morning brief" aria-label="Routine name" className={field} />
          <textarea value={prompt} onChange={(e) => setPrompt(e.target.value.slice(0, 2000))} placeholder="What should it do?" aria-label="What it should do" rows={3}
            className="w-full resize-none rounded-[18px] bg-ink/5 px-3.5 py-2.5 text-[14px] outline-none placeholder:text-ink-faint" />
          <input type="time" value={time} onChange={(e) => setTime(e.target.value)} aria-label="Time" className={field} />
          <div className="-mx-4"><Choice label="Repeat" value={repeat} options={REPEATS} onChange={setRepeat} /></div>
          <div className="flex justify-end gap-2">
            <button onClick={() => setAdding(false)} className="h-9 rounded-full px-4 text-[13px] text-ink-soft">Cancel</button>
            <button disabled={!prompt.trim()} onClick={add} className="h-9 rounded-full bg-ink px-4 text-[13px] font-medium text-paper disabled:opacity-40">Add</button>
          </div>
        </div>
      ) : (
        <>
          {routines.length > 0 && <Divider />}
          <button onClick={() => { native.haptic(); setAdding(true); }} className="w-full px-4 py-3.5 text-left text-[15px] active:bg-ink/5">New routine</button>
        </>
      )}
    </Section>
  );
}

function IconButton({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return (
    <button aria-label={label} onClick={() => { native.haptic(); onClick(); }} className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-ink-soft active:bg-ink/5">
      {children}
    </button>
  );
}
