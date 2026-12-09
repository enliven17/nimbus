import { useEffect, useState } from "react";
import type { Folder } from "../../lib/apps";
import { setPrefs, usePrefs } from "../../lib/prefs";
import type { App } from "../../native";
import Sheet from "../Sheet";
import { AppTile } from "./Tiles";

/** A folder's apps; renaming happens in the header field. */
export function FolderSheet({ folder, onClose, onLaunch, onMenu }: { folder: Folder | null; onClose: () => void; onLaunch: (a: App) => void; onMenu: (a: App) => void }) {
  return (
    <Sheet open={!!folder} onClose={onClose} scrim z="z-[56]" label={folder?.name ?? "Folder"} header={<h2 className="px-5 pb-2 pt-3 text-[20px] tracking-[-0.02em]">{folder?.name}</h2>}>
      <div className="no-scrollbar grid grid-cols-[repeat(auto-fill,minmax(76px,1fr))] gap-y-3 overflow-y-auto px-3" style={{ paddingBottom: "calc(var(--sab) + 20px)" }}>
        {folder?.apps.map((a) => <AppTile key={a.pkg} app={a} size={52} onLaunch={onLaunch} onMenu={onMenu} />)}
      </div>
    </Sheet>
  );
}

export function RenameSheet({ folder, onClose }: { folder: Folder | null; onClose: () => void }) {
  const { folderNames } = usePrefs();
  const [name, setName] = useState("");
  useEffect(() => { setName(folder?.name ?? ""); }, [folder]);
  const save = () => {
    if (folder) setPrefs({ folderNames: { ...folderNames, [folder.id]: name.trim().slice(0, 24) } });
    onClose();
  };
  return (
    <Sheet open={!!folder} onClose={onClose} scrim z="z-[56]" label="Rename folder" header={<h2 className="px-5 pb-2 pt-3 text-[20px] tracking-[-0.02em]">Rename folder</h2>}>
      <form onSubmit={(e) => { e.preventDefault(); save(); }} className="flex gap-2 px-4" style={{ paddingBottom: "calc(max(var(--sab), var(--ime)) + 20px)" }}>
        <input value={name} onChange={(e) => setName(e.target.value)} autoFocus aria-label="Folder name" className="h-12 min-w-0 flex-1 rounded-full bg-ink/5 px-5 text-[16px] outline-none" />
        <button type="submit" className="h-12 rounded-full bg-ink px-5 text-[15px] font-medium text-paper">Save</button>
      </form>
    </Sheet>
  );
}

export function AppMenu({ app, onClose, onDock, onInfo }: { app: App | null; onClose: () => void; onDock: (a: App) => void; onInfo: (a: App) => void }) {
  const row = "w-full rounded-[16px] px-4 py-3.5 text-left text-[15px] active:bg-ink/5";
  return (
    <Sheet open={!!app} onClose={onClose} scrim z="z-[57]" label={app?.label ?? "App"} header={<h2 className="truncate px-5 pb-2 pt-3 text-[20px] tracking-[-0.02em]">{app?.label}</h2>}>
      <div className="px-2" style={{ paddingBottom: "calc(var(--sab) + 16px)" }}>
        <button className={row} onClick={() => app && onDock(app)}>Add to dock</button>
        <button className={row} onClick={() => app && onInfo(app)}>App info</button>
      </div>
    </Sheet>
  );
}
