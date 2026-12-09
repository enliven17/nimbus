import { BOTS, DEFAULT_BOT, type Bot } from "../../lib/bots";
import { usePrefs } from "../../lib/prefs";
import { APP_NAME } from "../../brand";
import Orb from "../Orb";
import Sheet from "../Sheet";
import BotAvatar from "./BotAvatar";

interface Props {
  open: boolean;
  onClose: () => void;
  onChoose: (id: string) => void;
}

/** Choose who you talk to. Tiles wrap; nothing scrolls sideways. Faces stay still here to save battery. */
export default function BotPicker({ open, onClose, onChoose }: Props) {
  const { bot } = usePrefs();
  const tile = (id: string, name: string, vibe: string, face: React.ReactNode) => (
    <button key={id} aria-pressed={bot === id} onClick={() => onChoose(id)}
      className={`flex min-w-0 flex-col items-center gap-2 rounded-[22px] bg-surface/75 px-2 pb-3 pt-4 text-center ${bot === id ? "ring-2 ring-accent" : ""}`}>
      <span className="grid h-[68px] place-items-center">{face}</span>
      <span className="text-[15px] font-medium">{name}</span>
      <span className="text-[12px] leading-snug text-ink-soft">{vibe}</span>
    </button>
  );
  return (
    <Sheet open={open} onClose={onClose} scrim z="z-[58]" label="Nimbus Bots" header={<h2 className="px-5 pb-1 pt-3 text-[22px] tracking-[-0.02em]">Who do you want to talk to?</h2>}>
      <div className="no-scrollbar grid grid-cols-[repeat(auto-fill,minmax(140px,1fr))] gap-2 overflow-y-auto px-4 pt-2" style={{ paddingBottom: "calc(var(--sab) + 20px)" }}>
        {tile(DEFAULT_BOT, APP_NAME, "Just your AI, no persona", <Orb size={52} />)}
        {BOTS.map((b: Bot) => tile(b.id, b.name, b.vibe, <BotAvatar bot={b} size={13} />))}
      </div>
    </Sheet>
  );
}
