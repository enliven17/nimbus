import { ChevronDown } from "lucide-react";
import { useAgents, type AgentView } from "../../lib/agents";
import Sheet from "../Sheet";
import AgentDetail from "./AgentDetail";
import AgentEditor from "./AgentEditor";

interface Props {
  view: AgentView | null;
  onView: (v: AgentView | null) => void;
  /** False while another layer covers it, so faces hold still. */
  live: boolean;
}

/** The agent screens in one sheet: an agent's reports, or the editor. */
export default function AgentPanel({ view, onView, live }: Props) {
  const agents = useAgents();
  const agent = view?.id ? agents.find((a) => a.id === view.id) ?? null : null;
  // a deleted agent closes its sheet
  const open = !!view && (view.id === null || !!agent);
  const close = () => onView(null);
  const title = !view ? "" : view.edit ? (agent ? "Edit agent" : "New agent") : agent?.name ?? "";

  const header = (
    <div className="flex items-center gap-3 px-4 pb-3 pt-2">
      <button onClick={close} className="grid h-10 w-10 place-items-center rounded-full bg-surface/70" aria-label="Close">
        <ChevronDown className="h-5 w-5" />
      </button>
      {view?.edit && <h2 className="text-[17px] font-medium">{title}</h2>}
    </div>
  );

  return (
    <Sheet open={open} onClose={close} header={header} full z="z-40" label={title || "Agent"}>
      <div className="no-scrollbar flex-1 overflow-y-auto overscroll-contain">
        {view?.edit ? (
          <AgentEditor key={view.id ?? "new"} agent={agent} onDone={(id) => onView(id ? { id, edit: false } : null)} />
        ) : agent && (
          <AgentDetail a={agent} live={live} onEdit={() => onView({ id: agent.id, edit: true })} onClose={close} />
        )}
      </div>
    </Sheet>
  );
}
