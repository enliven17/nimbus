import { Sparkles } from "lucide-react";
import { memo } from "react";
import type { Bot } from "../../lib/bots";
import type { Run } from "../../run";
import BotAvatar from "../bots/BotAvatar";
import ConfirmInline from "./ConfirmInline";
import Reply from "./Reply";
import Steps from "./Steps";
import UserBubble from "./UserBubble";

interface Props {
  run: Run;
  instant: boolean;
  bot: Bot | null;
  onAnswer: (id: string, ok: boolean) => void;
  onEdit: (text: string) => void;
  /** Only the latest finished turn can be regenerated. */
  onRetry?: () => void;
}

/** One turn: the user's bubble, then the reply full width under a small mark, Claude app style. */
export default memo(function RunView({ run, instant, bot, onAnswer, onEdit, onRetry }: Props) {
  const working = run.status === "working";
  return (
    <div className="py-3">
      {run.prompt && <UserBubble text={run.prompt} onEdit={onEdit} />}
      <div className="mt-4" aria-live="polite">
        <div className="mb-1.5 flex min-h-8 items-center gap-2">
          {bot ? <BotAvatar bot={bot} size={4} /> : (
            <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-accent/15 text-accent-deep" aria-hidden>
              <Sparkles className="h-3.5 w-3.5" />
            </span>
          )}
          <div className="min-w-0 flex-1"><Steps steps={run.steps} working={working} thinking={working && !run.text} /></div>
        </div>
        <Reply text={run.text} streaming={working} instant={instant} onRetry={onRetry}>
          {run.confirms?.map((c) => <ConfirmInline key={c.id} c={c} onAnswer={onAnswer} />)}
        </Reply>
        {run.status === "error" && <p className="mt-2 rounded-2xl bg-accent/15 px-3.5 py-2.5 text-[14px] text-accent-deep">{run.error}</p>}
      </div>
    </div>
  );
});
