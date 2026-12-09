import { AnimatePresence, m } from "motion/react";
import { Copy, Pencil } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { copyText } from "../../lib/clipboard";
import { toast } from "../../lib/toast";
import { usePress } from "../../lib/usePress";
import { native } from "../../native";

/** The user's message. Long-press (or Enter) opens Copy / Edit; Edit puts it back in the prompt bar to change and resend. */
export default function UserBubble({ text, onEdit }: { text: string; onEdit: (text: string) => void }) {
  const [menu, setMenu] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const press = usePress({ onTap: () => setMenu(false), onLong: () => { native.haptic(); setMenu(true); } });

  useEffect(() => {
    if (!menu) return;
    const away = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setMenu(false); };
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [menu]);

  const act = (fn: () => void) => () => { setMenu(false); fn(); };

  return (
    <div ref={box} className="flex flex-col items-end">
      <m.div {...press} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setMenu(true); } }}
        role="button" tabIndex={0} aria-haspopup="menu" aria-label={`Your message: ${text}. Long press for options`}
        initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0, scale: menu ? 0.98 : 1 }}
        className="w-fit max-w-[85%] select-none whitespace-pre-wrap break-words rounded-[22px] rounded-br-[8px] bg-ink px-4 py-2.5 text-[15px] leading-snug text-paper">
        {text}
      </m.div>
      <AnimatePresence>
        {menu && (
          <m.div role="menu" initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }}
            className="mt-1.5 flex gap-1 rounded-full bg-surface p-1">
            <MenuItem icon={Copy} label="Copy" onClick={act(async () => { if (await copyText(text)) toast("Copied"); })} />
            <MenuItem icon={Pencil} label="Edit" onClick={act(() => onEdit(text))} />
          </m.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function MenuItem({ icon: Icon, label, onClick }: { icon: typeof Copy; label: string; onClick: () => void }) {
  return (
    <button role="menuitem" onClick={onClick} className="flex h-9 items-center gap-1.5 rounded-full px-3.5 text-[14px] active:bg-ink/5">
      <Icon className="h-3.5 w-3.5" />
      {label}
    </button>
  );
}
