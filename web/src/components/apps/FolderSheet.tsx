import { useEffect, useState } from "react";
import { addToFolder, removeFromFolders, renameFolder, ungroupFolder, type Folder } from "../../lib/apps";
import { getPrefs, setPrefs, usePrefs } from "../../lib/prefs";
import { native, type App } from "../../native";
import Sheet from "../Sheet";
import { AppTile } from "./Tiles";

const title = (text: string | undefined) => <h2 className="truncate px-5 pb-2 pt-3 text-[20px] tracking-[-0.02em]">{text}</h2>;
const row = "w-full rounded-[16px] px-4 py-3.5 text-left text-[15px] active:bg-ink/5";
const field = "h-12 min-w-0 flex-1 rounded-full bg-ink/5 px-5 text-[16px] outline-none placeholder:text-ink-faint";
const save = "h-12 rounded-full bg-ink px-5 text-[15px] font-medium text-paper disabled:opacity-40";

/** A folder's apps. */
export function FolderSheet({ folder, onClose, onLaunch, onMenu }: { folder: Folder | null; onClose: () => void; onLaunch: (a: App) => void; onMenu: (a: App) => void }) {
  return (
    <Sheet open={!!folder} onClose={onClose} scrim z="z-[56]" label={folder?.name ?? "Folder"} header={title(folder?.name)}>
      <div className="no-scrollbar grid grid-cols-[repeat(auto-fill,minmax(76px,1fr))] gap-y-3 overflow-y-auto px-3" style={{ paddingBottom: "calc(var(--sab) + 20px)" }}>
        {folder?.apps.map((a) => <AppTile key={a.pkg} app={a} size={52} onLaunch={onLaunch} onMenu={onMenu} />)}
      </div>
    </Sheet>
  );
}

/** Long press on a folder: rename it, or ungroup its apps back into the list. */
export function FolderMenu({ folder, onClose }: { folder: Folder | null; onClose: () => void }) {
  const [name, setName] = useState("");
  useEffect(() => {
    setName(folder?.name ?? "");
  }, [folder]);
  const done = (folders: ReturnType<typeof getPrefs>["folders"]) => {
    native.haptic("confirm");
    setPrefs({ folders });
    onClose();
  };
  return (
    <Sheet open={!!folder} onClose={onClose} scrim z="z-[57]" label="Folder" header={title(folder?.name)}>
      <div className="px-4" style={{ paddingBottom: "calc(max(var(--sab), var(--ime)) + 16px)" }}>
        <form onSubmit={(e) => { e.preventDefault(); if (folder) done(renameFolder(getPrefs().folders, folder.id, name)); }} className="flex gap-2">
          <input value={name} onChange={(e) => setName(e.target.value)} aria-label="Folder name" className={field} />
          <button type="submit" disabled={!name.trim()} className={save}>Rename</button>
        </form>
        <button className={`${row} mt-2`} onClick={() => folder && done(ungroupFolder(getPrefs().folders, folder.id))}>Ungroup</button>
      </div>
    </Sheet>
  );
}

interface AppMenuProps {
  app: App | null;
  onClose: () => void;
  onDock: (a: App) => void;
  onInfo: (a: App) => void;
  onFolder: (a: App) => void;
}

/** Long press on an app. */
export function AppMenu({ app, onClose, onDock, onInfo, onFolder }: AppMenuProps) {
  const { folders } = usePrefs();
  const inFolder = !!app && folders.some((f) => f.apps.includes(app.pkg));
  return (
    <Sheet open={!!app} onClose={onClose} scrim z="z-[57]" label={app?.label ?? "App"} header={title(app?.label)}>
      <div className="px-2" style={{ paddingBottom: "calc(var(--sab) + 16px)" }}>
        <button className={row} onClick={() => app && onDock(app)}>Add to dock</button>
        <button className={row} onClick={() => app && onFolder(app)}>Add to folder</button>
        {inFolder && (
          <button className={row} onClick={() => { if (app) setPrefs({ folders: removeFromFolders(getPrefs().folders, app.pkg) }); onClose(); }}>Take out of folder</button>
        )}
        <button className={row} onClick={() => app && onInfo(app)}>App info</button>
      </div>
    </Sheet>
  );
}

/** Pick a folder for an app, or name a new one. */
export function FolderPicker({ app, onClose }: { app: App | null; onClose: () => void }) {
  const { folders } = usePrefs();
  const [name, setName] = useState("");
  useEffect(() => {
    setName("");
  }, [app]);
  const put = (target: { id: string } | { name: string }) => {
    if (!app) return;
    native.haptic("confirm");
    setPrefs({ folders: addToFolder(getPrefs().folders, app.pkg, target, `f${Date.now().toString(36)}`) });
    onClose();
  };
  return (
    <Sheet open={!!app} onClose={onClose} scrim z="z-[58]" label="Add to folder" header={title("Add to folder")}>
      <div className="px-4" style={{ paddingBottom: "calc(max(var(--sab), var(--ime)) + 16px)" }}>
        {folders.map((f) => (
          <button key={f.id} className={row} onClick={() => put({ id: f.id })}>
            {f.name} <span className="text-ink-faint">{f.apps.length}</span>
          </button>
        ))}
        <form onSubmit={(e) => { e.preventDefault(); if (name.trim()) put({ name }); }} className="mt-2 flex gap-2">
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="New folder" aria-label="New folder name" className={field} />
          <button type="submit" disabled={!name.trim()} className={save}>Create</button>
        </form>
      </div>
    </Sheet>
  );
}
