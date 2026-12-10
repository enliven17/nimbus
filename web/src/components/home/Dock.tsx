import { m } from "motion/react";
import { Plus, SquareTerminal } from "lucide-react";
import { useMemo, useState } from "react";
import { defaultDock, DOCK_ICON } from "../../lib/apps";
import { launchApp } from "../../lib/launchApp";
import { usePrefs } from "../../lib/prefs";
import { usePress } from "../../lib/usePress";
import { native, type App } from "../../native";
import AppIcon from "../AppIcon";
import DockPicker from "./DockPicker";

export function useDock(apps: App[] | null): string[] {
  const { dock } = usePrefs();
  return useMemo(() => (dock.length ? dock : defaultDock(apps ?? [])), [dock, apps]);
}

/** Five favourite apps. Long press a slot to change it. With the Terminal widget on, a small Terminal key sits at the end. */
export default function Dock({ apps, onTerminal }: { apps: App[] | null; onTerminal?: () => void }) {
  const dock = useDock(apps);
  const [slot, setSlot] = useState<number | null>(null);
  const byPkg = useMemo(() => new Map((apps ?? []).map((a) => [a.pkg, a])), [apps]);

  return (
    <>
      <div className={`grid gap-1 rounded-[22px] p-1 ${onTerminal ? "grid-cols-[repeat(5,minmax(0,1fr))_28px]" : "grid-cols-5"}`} style={{ background: "var(--bg-1)" }} role="toolbar" aria-label="Dock">
        {Array.from({ length: 5 }, (_, i) => (
          <Slot key={i} app={byPkg.get(dock[i] ?? "")} onEdit={() => setSlot(i)} />
        ))}
        {onTerminal && (
          <m.button whileTap={{ scale: 0.9 }} onClick={() => { native.haptic(); onTerminal(); }} aria-label="Open Terminal" className="grid place-items-center rounded-full text-ink-soft">
            <SquareTerminal className="h-[18px] w-[18px]" strokeWidth={1.8} />
          </m.button>
        )}
      </div>
      <DockPicker slot={slot} apps={apps} dock={dock} onClose={() => setSlot(null)} />
    </>
  );
}

function Slot({ app, onEdit }: { app?: App; onEdit: () => void }) {
  const { themedIcons: themed, iconSize } = usePrefs();
  const press = usePress({
    onTap: () => {
      if (!app) return onEdit();
      launchApp(app);
    },
    onLong: () => { native.haptic("long"); onEdit(); },
  });
  return (
    <m.button whileTap={{ scale: 0.9 }} {...press} aria-label={app ? `${app.label}. Long press to change` : "Add an app to the dock"}
      className="dock-slot flex w-full min-w-0 items-center justify-center rounded-[16px]" style={{ height: Math.max(48, DOCK_ICON[iconSize] + 10) }}>
      {app ? (
        <AppIcon app={app} size={DOCK_ICON[iconSize]} themed={themed} />
      ) : (
        <span style={{ width: DOCK_ICON[iconSize], height: DOCK_ICON[iconSize] }} className="grid place-items-center rounded-[14px] border-[1.5px] border-dashed border-ink/20 text-ink-faint"><Plus className="h-5 w-5" /></span>
      )}
    </m.button>
  );
}
