import { Search } from "lucide-react";
import { useMemo, useState } from "react";
import { setDockSlot } from "../../lib/apps";
import { setPrefs } from "../../lib/prefs";
import { native, type App } from "../../native";
import AppIcon from "../AppIcon";
import Sheet from "../Sheet";

interface Props {
  slot: number | null;
  apps: App[] | null;
  dock: string[];
  onClose: () => void;
}

/** Choose which app sits in one dock slot. */
export default function DockPicker({ slot, apps, dock, onClose }: Props) {
  const [q, setQ] = useState("");
  const list = useMemo(() => {
    const query = q.trim().toLowerCase();
    return [...(apps ?? [])].filter((a) => !query || a.label.toLowerCase().includes(query)).sort((a, b) => a.label.localeCompare(b.label));
  }, [apps, q]);

  const choose = (pkg: string) => {
    if (slot === null) return;
    native.haptic("confirm");
    setPrefs({ dock: setDockSlot(dock, slot, pkg) });
    setQ("");
    onClose();
  };
  const remove = () => {
    if (slot === null) return;
    setPrefs({ dock: dock.filter((_, i) => i !== slot) });
    onClose();
  };

  return (
    <Sheet open={slot !== null} onClose={onClose} scrim label="Choose a dock app" header={<h2 className="px-5 pb-2 pt-3 text-[20px] tracking-[-0.02em]">Dock app</h2>}>
      <div className="px-4">
        <label className="flex h-11 items-center gap-2 rounded-full bg-ink/5 px-4">
          <Search className="h-4 w-4 text-ink-faint" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search apps" aria-label="Search apps" className="h-full min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:text-ink-faint" />
        </label>
      </div>
      <div className="no-scrollbar mt-2 min-h-0 flex-1 overflow-y-auto px-2" style={{ paddingBottom: "calc(var(--sab) + 16px)" }}>
        {slot !== null && dock[slot] && (
          <button onClick={remove} className="w-full rounded-[16px] px-3 py-3 text-left text-[15px] text-ink-soft active:bg-ink/5">Leave this slot empty</button>
        )}
        {list.map((a) => (
          <button key={a.pkg} onClick={() => choose(a.pkg)} className="flex w-full items-center gap-3 rounded-[16px] px-3 py-2 text-left active:bg-ink/5">
            <AppIcon app={a} size={36} />
            <span className="flex-1 truncate text-[15px]">{a.label}</span>
          </button>
        ))}
      </div>
    </Sheet>
  );
}
