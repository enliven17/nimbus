import { AnimatePresence, m } from "motion/react";
import { Search, SquareTerminal, X } from "lucide-react";
import { memo, useCallback, useMemo, useState } from "react";
import { spring } from "../lib/motion";
import { native, type App } from "../native";
import { AppIcon } from "./PromptBar";

interface Props {
  open: boolean;
  apps: App[] | null;
  onClose: () => void;
  onTerminal: () => void;
}

/** All apps. Its glass grows out of the Apps pill through a shared layout id. */
export default function Drawer({ open, apps, onClose, onTerminal }: Props) {
  const [q, setQ] = useState("");
  const shown = useMemo(() => {
    const query = q.trim().toLowerCase();
    return query ? (apps ?? []).filter((a) => a.label.toLowerCase().includes(query)) : apps ?? [];
  }, [apps, q]);

  const launch = useCallback((app: App) => {
    native.haptic();
    native.launch(app.pkg);
    setQ("");
    onClose();
  }, [onClose]);

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-label="Apps">
          <m.div layoutId="apps-surface" className="glass-strong absolute inset-0" style={{ borderRadius: 0 }} transition={spring} />
          <m.div
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0, transition: { ...spring, delay: 0.05 } }}
            exit={{ opacity: 0, y: 16, transition: { duration: 0.12 } }}
            className="relative flex h-full flex-col"
            style={{ paddingTop: "calc(var(--sat) + 10px)" }}
          >
            <div className="flex items-center gap-2 px-4">
              <label className="flex h-12 flex-1 items-center gap-2 rounded-full bg-surface/80 px-4">
                <Search className="h-4 w-4 text-ink-faint" />
                <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search apps" autoComplete="off" aria-label="Search apps"
                  className="h-full min-w-0 flex-1 bg-transparent text-[16px] outline-none placeholder:text-ink-faint"
                  onKeyDown={(e) => { if (e.key === "Enter" && shown[0]) launch(shown[0]); }} />
              </label>
              <button onClick={() => { native.haptic(); onTerminal(); }} className="grid h-12 w-12 place-items-center rounded-full bg-surface/80" aria-label="Terminal">
                <SquareTerminal className="h-5 w-5" strokeWidth={1.8} />
              </button>
              <button onClick={onClose} className="grid h-12 w-12 place-items-center rounded-full bg-surface/80" aria-label="Close">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="no-scrollbar mt-3 flex-1 overflow-y-auto px-3" style={{ paddingBottom: "calc(var(--sab) + 24px)" }}>
              {apps === null ? (
                <Skeleton />
              ) : shown.length === 0 ? (
                <p className="mt-10 text-center text-[15px] text-ink-soft">No apps match "{q}"</p>
              ) : (
                <AppGrid apps={shown} onLaunch={launch} />
              )}
            </div>
          </m.div>
        </div>
      )}
    </AnimatePresence>
  );
}

const AppGrid = memo(function AppGrid({ apps, onLaunch }: { apps: App[]; onLaunch: (a: App) => void }) {
  return (
    <div className="grid grid-cols-4 gap-y-4">
      {apps.map((app, i) => (
        <m.button key={app.pkg} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ ...spring, delay: Math.min(i, 20) * 0.012 }}
          onClick={() => onLaunch(app)}
          onContextMenu={(e) => { e.preventDefault(); native.haptic("long"); native.appInfo(app.pkg); }}
          className="flex flex-col items-center gap-1.5 rounded-2xl py-1.5 active:bg-surface/60">
          <AppIcon app={app} size={52} />
          <span className="w-full truncate px-1 text-center text-[12px]">{app.label}</span>
        </m.button>
      ))}
    </div>
  );
});

function Skeleton() {
  return (
    <div className="grid grid-cols-4 gap-y-5">
      {Array.from({ length: 16 }).map((_, i) => (
        <div key={i} className="flex flex-col items-center gap-2">
          <div className="skeleton h-[52px] w-[52px] rounded-[16px]" />
          <div className="skeleton h-2.5 w-12 rounded-full" />
        </div>
      ))}
    </div>
  );
}
