import { Plus } from "lucide-react";
import { useAgents, type AgentView } from "../../lib/agents";
import { BOTS, findBot } from "../../lib/bots";
import { usePaused } from "../../lib/lifecycle";
import { native, type UserAgent } from "../../native";
import BotAvatar from "../bots/BotAvatar";

export const faceFor = (avatar: string) => findBot(avatar) ?? BOTS[0];

/** The user's background agents as app-like tiles, plus one to make a new agent. */
export default function AgentsRow({ onOpen, covered }: { onOpen: (v: AgentView) => void; covered: boolean }) {
  const agents = useAgents();
  // faces only move while their agent runs and home is on screen
  const visible = !usePaused() && !covered;
  const open = (v: AgentView) => { native.haptic(); onOpen(v); };

  return (
    <div className="glass-strong rounded-[22px] p-2">
      <ul className="no-scrollbar flex gap-1 overflow-x-auto" aria-label="Agents">
        {agents.map((a) => (
          <li key={a.id}><Tile a={a} live={visible && a.running} onClick={() => open({ id: a.id, edit: false })} /></li>
        ))}
        <li>
          <button onClick={() => open({ id: null, edit: true })} aria-label="New agent"
            className="flex w-[72px] flex-col items-center gap-1.5 rounded-[18px] py-2 active:bg-ink/5">
            <span className="grid h-11 w-11 place-items-center rounded-[16px] border border-dashed border-ink/20 text-ink-soft"><Plus className="h-5 w-5" /></span>
            <span className="text-[12px] text-ink-soft">New</span>
          </button>
        </li>
        {agents.length === 0 && (
          <li className="flex min-w-0 items-center pr-2 text-[13px] leading-snug text-ink-soft">
            Agents do a job for you on a schedule, like finding new job posts every morning.
          </li>
        )}
      </ul>
    </div>
  );
}

function Tile({ a, live, onClick }: { a: UserAgent; live: boolean; onClick: () => void }) {
  const state = a.running ? "working" : a.paused ? "paused" : a.unread ? "new report" : "";
  return (
    <button onClick={onClick} aria-label={`${a.name}${state ? `, ${state}` : ""}`}
      className="relative flex w-[72px] flex-col items-center gap-1.5 rounded-[18px] py-2 active:bg-ink/5">
      <span className={`relative grid h-11 w-11 place-items-center overflow-hidden rounded-[16px] bg-ink/[0.05] ${a.paused ? "opacity-50" : ""}`}>
        <BotAvatar bot={faceFor(a.avatar)} size={7} live={live} mood={a.running ? "thinking" : "idle"} />
        {a.running && <span aria-hidden className="absolute inset-0 animate-pulse rounded-[16px] ring-2 ring-accent/60" />}
      </span>
      {a.unread && !a.running && <span aria-hidden className="absolute right-3 top-1.5 h-2.5 w-2.5 rounded-full bg-accent ring-2 ring-paper" />}
      <span className="w-full truncate px-1 text-center text-[12px]">{a.name}</span>
    </button>
  );
}
