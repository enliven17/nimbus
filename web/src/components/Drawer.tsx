import { AnimatePresence, motion } from "motion/react";
import { Search, X } from "lucide-react";
import { useMemo, useState } from "react";
import { native, type App } from "../native";
import { AppIcon } from "./PromptBar";

export default function Drawer({ open, apps, onClose }: { open: boolean; apps: App[] | null; onClose: () => void }) {
  const [q, setQ] = useState("");
  const shown = useMemo(() => (apps ?? []).filter((a) => a.label.toLowerCase().includes(q.trim().toLowerCase())), [apps, q]);

  const launch = (app: App) => {
    native.haptic();
    native.launch(app.pkg);
    setQ("");
    onClose();
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ y: "100%", opacity: 0.6 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: "100%", opacity: 0.6 }}
          transition={{ type: "spring", stiffness: 320, damping: 34 }}
          className="glass-strong fixed inset-0 z-50 flex flex-col"
          style={{ paddingTop: "calc(var(--sat) + 10px)" }}
        >
          <div className="flex items-center gap-2 px-4">
            <div className="flex h-12 flex-1 items-center gap-2 rounded-full bg-white/80 px-4">
              <Search className="h-4 w-4 text-ink-faint" />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search apps" autoComplete="off"
                className="h-full min-w-0 flex-1 bg-transparent text-[16px] outline-none placeholder:text-ink-faint"
                onKeyDown={(e) => { if (e.key === "Enter" && shown[0]) launch(shown[0]); }} />
            </div>
            <button onClick={onClose} className="grid h-12 w-12 place-items-center rounded-full bg-white/80" aria-label="Close">
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="no-scrollbar mt-3 flex-1 overflow-y-auto px-3" style={{ paddingBottom: "calc(var(--sab) + 24px)" }}>
            {apps === null ? (
              <div className="grid grid-cols-4 gap-y-5">
                {Array.from({ length: 16 }).map((_, i) => (
                  <div key={i} className="flex flex-col items-center gap-2">
                    <div className="skeleton h-[52px] w-[52px] rounded-[16px]" />
                    <div className="skeleton h-2.5 w-12 rounded-full" />
                  </div>
                ))}
              </div>
            ) : shown.length === 0 ? (
              <p className="mt-10 text-center text-[15px] text-ink-soft">No apps match "{q}"</p>
            ) : (
              <div className="grid grid-cols-4 gap-y-4">
                {shown.map((app, i) => (
                  <motion.button key={app.pkg} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i, 20) * 0.012 }}
                    onClick={() => launch(app)}
                    onContextMenu={(e) => { e.preventDefault(); native.haptic("long"); native.appInfo(app.pkg); }}
                    className="flex flex-col items-center gap-1.5 rounded-2xl py-1.5 active:bg-white/60">
                    <AppIcon app={app} size={52} />
                    <span className="w-full truncate px-1 text-center text-[12px]">{app.label}</span>
                  </motion.button>
                ))}
              </div>
            )}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
