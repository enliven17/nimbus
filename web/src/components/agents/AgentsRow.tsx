import { Plus } from "lucide-react";
import { useAgents, type AgentView } from "../../lib/agents";
import { BOTS, findBot } from "../../lib/bots";
import { usePaused } from "../../lib/lifecycle";
import { native, type UserAgent } from "../../native";
import AgentOrb from "./AgentOrb";

export const faceFor = (avatar: string) => findBot(avatar) ?? BOTS[0];

/** The user's background agents as app-like tiles, plus one to make a new agent. */
export default function AgentsRow({ onOpen, covered }: { onOpen: (v: AgentView) => void; covered: boolean }) {
  const agents = useAgents();
  // faces only move while their agent runs and home is on screen
  const visible = !usePaused() && !covered;
  const open = (v: AgentView) => { native.haptic(); onOpen(v); };

  return (
    <div className="glass-strong rounded-[22px] p-1.5">
      <ul className="no-scrollbar flex items-center gap-1 overflow-x-auto rounded-[16px] pr-6" aria-label="Agents"
        style={{ maskImage: "linear-gradient(90deg, #000 calc(100% - 28px), transparent)", WebkitMaskImage: "linear-gradient(90deg, #000 calc(100% - 28px), transparent)" }}>
        {agents.map((a) => (
          <li key={a.id} className="shrink-0"><Tile a={a} live={visible && a.running} onClick={() => open({ id: a.id, edit: false })} /></li>
        ))}
        <li className="shrink-0">
          <button onClick={() => open({ id: null, edit: true })} aria-label="New agent"
            className="grid h-11 w-11 place-items-center rounded-full text-ink-soft active:bg-ink/5">
            <span className="grid h-8 w-8 place-items-center rounded-full border border-dashed border-ink/25"><Plus className="h-4 w-4" /></span>
          </button>
        </li>
        {agents.length === 0 && (
          <li className="min-w-0 pr-2 text-[13px] leading-snug text-ink-soft">New agent: a job done for you on a schedule</li>
        )}
      </ul>
    </div>
  );
}

function Tile({ a, live, onClick }: { a: UserAgent; live: boolean; onClick: () => void }) {
  const state = a.running ? "working" : a.paused ? "paused" : a.unread ? "new report" : "";
  return (
    <button onClick={onClick} aria-label={`${a.name}${state ? `, ${state}` : ""}`}
      className="flex h-11 max-w-[150px] items-center gap-2 rounded-full bg-ink/[0.05] pl-1.5 pr-3.5 active:bg-ink/10">
      <span className={`relative grid h-8 w-8 shrink-0 place-items-center rounded-full ${a.paused ? "opacity-50" : ""}`}>
        <AgentOrb avatar={a.avatar} size={28} live={live} />
        {a.running && <span aria-hidden className="absolute inset-0 animate-pulse rounded-full ring-2 ring-accent/60" />}
        {a.unread && !a.running && <span aria-hidden className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-accent ring-2 ring-paper" />}
      </span>
      <span className="truncate text-[13px]">{a.name}</span>
    </button>
  );
}
