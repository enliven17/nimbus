import { m } from "motion/react";
import type { Folder } from "../../lib/apps";
import { usePress } from "../../lib/usePress";
import { native, type App } from "../../native";
import AppIcon from "../AppIcon";

// cells stretch to fill their grid row; content stays centred so spare height becomes even spacing
const cell = "flex min-w-0 flex-col items-center justify-center gap-1.5 rounded-2xl py-1 active:bg-ink/5";

export function AppTile({ app, size, onLaunch, onMenu }: { app: App; size: number; onLaunch: (a: App) => void; onMenu: (a: App) => void }) {
  const press = usePress({ onTap: () => onLaunch(app), onLong: () => { native.haptic("long"); onMenu(app); } });
  return (
    <m.button whileTap={{ scale: 0.92 }} {...press} className={cell} aria-label={`${app.label}. Long press for options`}>
      <AppIcon app={app} size={size} />
      <span className="w-full truncate px-1 text-center text-[12px]">{app.label}</span>
    </m.button>
  );
}

/** A folder shows up to four of its apps as a little grid. */
export function FolderTile({ folder, size, onOpen, onRename }: { folder: Folder; size: number; onOpen: (f: Folder) => void; onRename: (f: Folder) => void }) {
  const press = usePress({ onTap: () => { native.haptic(); onOpen(folder); }, onLong: () => { native.haptic("long"); onRename(folder); } });
  const mini = Math.floor((size - 14) / 2);
  return (
    <m.button whileTap={{ scale: 0.92 }} {...press} className={cell} aria-label={`${folder.name} folder, ${folder.apps.length} apps. Long press to rename`}>
      <span className="grid grid-cols-2 place-items-center gap-1 bg-ink/[0.07] p-1.5" style={{ width: size, height: size, borderRadius: Math.round(size * 0.3) }}>
        {folder.apps.slice(0, 4).map((a) => <AppIcon key={a.pkg} app={a} size={mini} />)}
      </span>
      <span className="w-full truncate px-1 text-center text-[12px]">{folder.name}</span>
    </m.button>
  );
}
