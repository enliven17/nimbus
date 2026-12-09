import { m } from "motion/react";
import { Plus } from "lucide-react";
import { useMemo, useState } from "react";
import { defaultDock, recordLaunch } from "../../lib/apps";
import { usePrefs } from "../../lib/prefs";
import { usePress } from "../../lib/usePress";
import { native, type App } from "../../native";
import AppIcon from "../AppIcon";
import DockPicker from "./DockPicker";

export function useDock(apps: App[] | null): string[] {
  const { dock } = usePrefs();
  return useMemo(() => (dock.length ? dock : defaultDock(apps ?? [])), [dock, apps]);
}

/** Five favourite apps. Long press a slot to change it. */
export default function Dock({ apps }: { apps: App[] | null }) {
  const dock = useDock(apps);
  const [slot, setSlot] = useState<number | null>(null);
  const byPkg = useMemo(() => new Map((apps ?? []).map((a) => [a.pkg, a])), [apps]);

  return (
    <>
      <div className="grid grid-cols-5 gap-1 rounded-[24px] p-2" style={{ background: "var(--bg-1)" }} role="toolbar" aria-label="Dock">
        {Array.from({ length: 5 }, (_, i) => (
          <Slot key={i} app={byPkg.get(dock[i] ?? "")} onEdit={() => setSlot(i)} />
        ))}
      </div>
      <DockPicker slot={slot} apps={apps} dock={dock} onClose={() => setSlot(null)} />
    </>
  );
}

function Slot({ app, onEdit }: { app?: App; onEdit: () => void }) {
  const press = usePress({
    onTap: () => {
      if (!app) return onEdit();
      native.haptic();
      recordLaunch(app.pkg);
      native.launch(app.pkg);
    },
    onLong: () => { native.haptic("long"); onEdit(); },
  });
  return (
    <m.button whileTap={{ scale: 0.9 }} {...press} aria-label={app ? `${app.label}. Long press to change` : "Add an app to the dock"}
      className="grid aspect-square w-full place-items-center rounded-[18px]">
      {app ? (
        <AppIcon app={app} size={46} />
      ) : (
        <span className="grid h-[46px] w-[46px] place-items-center rounded-[14px] border-[1.5px] border-dashed border-ink/20 text-ink-faint"><Plus className="h-5 w-5" /></span>
      )}
    </m.button>
  );
}
