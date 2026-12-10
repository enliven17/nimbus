import { useState } from "react";
import { describeSchedule, SCHEDULE_PRESETS, TEMPLATES, type Template } from "../../lib/agents";
import { BOTS } from "../../lib/bots";
import { native, type AgentDraft, type UserAgent } from "../../native";
import AgentOrb from "./AgentOrb";

const chip = (on: boolean) => `h-9 shrink-0 rounded-full px-3.5 text-[14px] ${on ? "bg-ink text-paper" : "bg-ink/5"}`;
const field = "w-full rounded-[16px] bg-ink/5 px-3.5 py-3 text-[15px] outline-none focus:ring-2 focus:ring-accent/50";

/** Make or change an agent: pick a template, then name, face, job and schedule. */
export default function AgentEditor({ agent, onDone }: { agent: UserAgent | null; onDone: (id: string | null) => void }) {
  const [draft, setDraft] = useState<AgentDraft | null>(agent && { name: agent.name, avatar: agent.avatar, role: agent.role, schedule: agent.schedule });
  const [custom, setCustom] = useState("");
  const [error, setError] = useState("");

  if (!draft) return <Templates onPick={(t) => setDraft({ name: t.name, avatar: t.avatar, role: t.role, schedule: t.schedule })} />;

  const set = (patch: Partial<AgentDraft>) => { setError(""); setDraft({ ...draft, ...patch }); };
  const parsed = custom.trim() ? native.parseSchedule(custom) : "";

  const save = () => {
    const name = draft.name.trim();
    if (!name || !draft.role.trim()) return setError("Give it a name and a job");
    if (draft.role.includes("[")) return setError("Fill in the parts in [brackets] first");
    const result = agent ? native.updateAgent(agent.id, { ...draft, name }) : native.addAgent({ ...draft, name });
    if (result) return setError(result);
    native.haptic("confirm");
    onDone(agent?.id ?? null);
  };

  return (
    <div className="mx-auto max-w-[720px] space-y-5 px-4 pb-[calc(var(--sab)+24px)]">
      <label className="block">
        <span className="mb-1.5 block text-[13px] text-ink-soft">Name</span>
        <input value={draft.name} onChange={(e) => set({ name: e.target.value })} maxLength={40} placeholder="Job finder" className={field} />
      </label>

      <div>
        <span className="mb-1.5 block text-[13px] text-ink-soft">Colour</span>
        <div className="no-scrollbar -m-1.5 flex gap-1.5 overflow-x-auto p-1.5" role="radiogroup" aria-label="Colour">
          {BOTS.map((b) => (
            <button key={b.id} role="radio" aria-checked={draft.avatar === b.id} aria-label={b.name} onClick={() => set({ avatar: b.id })}
              className={`grid h-14 w-14 shrink-0 place-items-center rounded-[18px] ${draft.avatar === b.id ? "bg-ink/10 ring-2 ring-accent" : "bg-ink/[0.04]"}`}>
              <AgentOrb avatar={b.id} size={30} />
            </button>
          ))}
        </div>
      </div>

      <label className="block">
        <span className="mb-1.5 block text-[13px] text-ink-soft">Its job</span>
        <textarea value={draft.role} onChange={(e) => set({ role: e.target.value })} rows={6} maxLength={2000}
          placeholder="What should it do each time, and what should it report?" className={`${field} resize-none leading-relaxed`} />
      </label>

      <div>
        <span className="mb-1.5 block text-[13px] text-ink-soft">When</span>
        <div className="flex flex-wrap gap-2">
          {SCHEDULE_PRESETS.map((p) => (
            <button key={p.spec} aria-pressed={draft.schedule === p.spec} onClick={() => { setCustom(""); set({ schedule: p.spec }); }} className={chip(draft.schedule === p.spec)}>{p.label}</button>
          ))}
        </div>
        <input value={custom} onChange={(e) => { setCustom(e.target.value); const s = native.parseSchedule(e.target.value); if (s) set({ schedule: s }); }}
          placeholder="Or type times, like every day at 7:00 and 21:00" className={`${field} mt-2`} aria-label="Custom schedule" />
        <p className="mt-1.5 text-[13px] text-ink-soft" aria-live="polite">
          {custom.trim() && !parsed ? "Not sure what that means yet. Try \"every day at 9:00\" or \"every 4 hours\"." : describeSchedule(draft.schedule)}
        </p>
      </div>

      <p className="text-[13px] leading-relaxed text-ink-soft">
        It runs on your AI at these times and skips a run when the battery is low or battery saver is on. Reports show up here and on its tile.
      </p>

      {error && <p role="alert" className="rounded-2xl bg-accent/15 px-3.5 py-2.5 text-[14px] text-accent-deep">{error}</p>}
      <div className="flex justify-end gap-2">
        {!agent && <button onClick={() => setDraft(null)} className="h-11 rounded-full px-5 text-[15px] text-ink-soft">Templates</button>}
        <button onClick={save} className="h-11 rounded-full bg-ink px-6 text-[15px] font-medium text-paper">{agent ? "Save" : "Create agent"}</button>
      </div>
    </div>
  );
}

function Templates({ onPick }: { onPick: (t: Template) => void }) {
  return (
    <div className="mx-auto max-w-[720px] px-4 pb-[calc(var(--sab)+24px)]">
      <p className="mb-3 text-[15px] text-ink-soft">Start from one of these and make it yours.</p>
      <ul className="grid grid-cols-2 gap-2">
        {TEMPLATES.map((t) => {
          const face = BOTS.find((b) => b.id === t.avatar) ?? BOTS[0];
          return (
            <li key={t.id}>
              <button onClick={() => { native.haptic(); onPick(t); }} className="flex w-full items-center gap-3 rounded-[20px] bg-ink/[0.04] p-3 text-left active:bg-ink/10">
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-[14px] bg-paper/60"><AgentOrb avatar={face.id} size={28} /></span>
                <span className="text-[14px] font-medium">{t.label}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
