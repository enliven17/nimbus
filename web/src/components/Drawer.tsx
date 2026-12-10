import { m, type MotionValue } from "motion/react";
import { Search, SquareTerminal, X } from "lucide-react";
import { forwardRef, useCallback, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState } from "react";
import { addToDock, buildTiles, launchCounts, type Folder } from "../lib/apps";
import { launchApp } from "../lib/launchApp";
import { getPrefs, setPrefs, usePrefs } from "../lib/prefs";
import { native, type App } from "../native";
import { AppMenu, FolderMenu, FolderPicker, FolderSheet } from "./apps/FolderSheet";
import Pager from "./apps/Pager";
import { AppTile } from "./apps/Tiles";
import { useGrid } from "./apps/useGrid";
import { useDock } from "./home/Dock";

interface Props {
  open: boolean;
  visible: boolean;
  keyboard: boolean;
  x: MotionValue<string>;
  apps: App[] | null;
  onClose: () => void;
  onTerminal: () => void;
}

export interface DrawerHandle {
  back: () => void;
}

/** All apps: slides in from the left, your folders first, then by how often you open them. */
const Drawer = forwardRef<DrawerHandle, Props>(function Drawer({ open, visible, keyboard, x, apps, onClose, onTerminal }, ref) {
  const [q, setQ] = useState("");
  const [folder, setFolder] = useState<Folder | null>(null);
  const [folderMenu, setFolderMenu] = useState<Folder | null>(null);
  const [menu, setMenu] = useState<App | null>(null);
  const [picking, setPicking] = useState<App | null>(null);
  const { folders } = usePrefs();
  const panel = useRef<HTMLDivElement>(null);
  const overlays = useRef<HTMLDivElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const menuTriggers = useRef(new Map<string, HTMLElement>());
  const previousOverlay = useRef<string | null>(null);
  const dock = useDock(apps);
  const [area, measured] = useGrid();
  // first frame before the area is measured
  const grid = measured ?? { cols: 4, rows: 5, icon: 56 };
  const overlay = picking ? "picker" : menu ? "app-menu" : folderMenu ? "folder-menu" : folder ? "folder" : null;

  const activeDialog = () => overlay
    ? overlays.current?.querySelector<HTMLElement>(`[data-layer="${overlay}"] [role="dialog"]`)
    : panel.current;

  const back = () => {
    if (picking) setPicking(null);
    else if (menu) setMenu(null);
    else if (folderMenu) setFolderMenu(null);
    else if (folder) setFolder(null);
    else onClose();
  };
  useImperativeHandle(ref, () => ({ back }));

  useLayoutEffect(() => {
    const previous = previousOverlay.current;
    const dialog = activeDialog();
    const focused = document.activeElement;
    if (overlay && overlay !== previous && focused instanceof HTMLElement && focused !== document.body && !dialog?.contains(focused)) {
      if (!menuTriggers.current.has(overlay)) menuTriggers.current.set(overlay, focused);
    }
    previousOverlay.current = overlay;
    if (panel.current) panel.current.inert = !open || !!overlay;
    for (const layer of Array.from(overlays.current?.children ?? [])) {
      if (layer instanceof HTMLElement) layer.inert = !open || layer.dataset.layer !== overlay;
    }
    if (!open) return;
    if (previous && previous !== overlay) {
      const trigger = menuTriggers.current.get(previous);
      if (trigger && dialog?.contains(trigger)) {
        menuTriggers.current.delete(previous);
        trigger.focus({ preventScroll: true });
        return;
      }
    }
    if (overlay) {
      dialog?.focus({ preventScroll: true });
    } else {
      (keyboard ? search.current : panel.current)?.focus({ preventScroll: true });
    }
  }, [open, visible, overlay, keyboard]);

  useEffect(() => {
    if (open) return;
    setQ("");
    setFolder(null);
    setFolderMenu(null);
    setMenu(null);
    setPicking(null);
    menuTriggers.current.clear();
  }, [open]);

  // Counts are read when the drawer opens, so the order does not shuffle under your finger
  const tiles = useMemo(() => buildTiles(apps ?? [], launchCounts(), folders), [apps, folders, open]);
  const query = q.trim().toLowerCase();
  const found = useMemo(() => (query ? (apps ?? []).filter((a) => a.label.toLowerCase().includes(query)) : []), [apps, query]);

  const launch = useCallback((app: App) => {
    if (launchApp(app)) onClose();
  }, [onClose]);

  return (
    <div onKeyDown={(e) => {
      if (!open || e.nativeEvent.isComposing) return;
      if (e.key === "Escape") {
        e.preventDefault();
        back();
      } else if (e.key === "Tab") {
        const dialog = activeDialog();
        if (!dialog) return;
        const items = Array.from(dialog.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled), a[href]'))
          .filter((el) => el.tabIndex >= 0 && el.getClientRects().length > 0 && !el.closest("[inert]"));
        const boundary = e.shiftKey ? items[0] : items.at(-1);
        const current = document.activeElement as HTMLElement | null;
        if (!current || !items.includes(current) || current === boundary) {
          e.preventDefault();
          (e.shiftKey ? items.at(-1) : items[0])?.focus();
        }
      }
    }}>
        {visible && (
          <m.div
            ref={panel}
            role="dialog"
            aria-modal={open && !overlay ? "true" : undefined}
            aria-hidden={!open || !!overlay}
            aria-label="Apps"
            tabIndex={-1}
            data-drawer-swipe={open && !overlay && !query ? "" : undefined}
            className={`glass-strong fixed inset-0 z-50 flex flex-col outline-none ${open ? "" : "pointer-events-none"}`}
            style={{ x, paddingTop: "calc(var(--sat) + 10px)", paddingBottom: "calc(var(--sab) + 12px)" }}
          >
            <div className="mx-auto flex w-full max-w-[960px] items-center gap-2 px-4">
              <label className="flex h-12 min-w-0 flex-1 items-center gap-2 rounded-full bg-surface/80 px-4">
                <Search className="h-4 w-4 shrink-0 text-ink-faint" />
                <input ref={search} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search apps" autoComplete="off" aria-label="Search apps"
                  className="h-full min-w-0 flex-1 bg-transparent text-[16px] outline-none placeholder:text-ink-faint"
                  onKeyDown={(e) => { if (e.key === "Enter" && !e.nativeEvent.isComposing && found[0]) launch(found[0]); }} />
              </label>
              <button onClick={() => { native.haptic(); onTerminal(); }} className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-surface/80" aria-label="Terminal">
                <SquareTerminal className="h-5 w-5" strokeWidth={1.8} />
              </button>
              <button onClick={onClose} className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-surface/80" aria-label="Close">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div ref={area} className="mx-auto mt-4 min-h-0 w-full max-w-[960px] flex-1">
              {apps === null ? (
                <Skeleton />
              ) : !measured ? null : query ? (
                found.length ? (
                  <div className="no-scrollbar grid h-full content-start gap-y-2 overflow-y-auto px-3" style={{ gridTemplateColumns: `repeat(${grid.cols}, minmax(0, 1fr))`, paddingBottom: "max(0px, calc(var(--ime) - var(--sab)))" }}>
                    {found.map((a) => <AppTile key={a.pkg} app={a} size={grid.icon} onLaunch={launch} onMenu={setMenu} />)}
                  </div>
                ) : (
                  <div className="mt-8 px-5 text-center">
                    <p role="status" className="text-[15px] text-ink-soft [overflow-wrap:anywhere]">No apps match "{q}"</p>
                    <button onClick={() => { setQ(""); search.current?.focus(); }} className="mt-2 h-12 rounded-full bg-surface/80 px-4 text-[14px]">Clear search</button>
                  </div>
                )
              ) : apps.length === 0 ? (
                <p role="status" className="mt-8 px-5 text-center text-[15px] text-ink-soft">No apps available</p>
              ) : (
                <Pager tiles={tiles} {...grid} onLaunch={launch} onMenu={setMenu} onFolder={setFolder} onRename={setFolderMenu} />
              )}
            </div>
          </m.div>
        )}
      <div ref={overlays}>
      <div data-layer="folder" aria-hidden={overlay !== "folder"}><FolderSheet folder={open ? folder : null} onClose={() => setFolder(null)} onLaunch={launch} onMenu={setMenu} /></div>
      <div data-layer="folder-menu" aria-hidden={overlay !== "folder-menu"}><FolderMenu folder={open ? folderMenu : null} onClose={() => setFolderMenu(null)} /></div>
      <div data-layer="picker" aria-hidden={overlay !== "picker"}><FolderPicker app={open ? picking : null} onClose={() => setPicking(null)} /></div>
      <div data-layer="app-menu" aria-hidden={overlay !== "app-menu"}><AppMenu app={open ? menu : null} onClose={() => setMenu(null)}
        onDock={(a) => { native.haptic("confirm"); setPrefs({ dock: addToDock(getPrefs().dock.length ? getPrefs().dock : dock, a.pkg) }); setMenu(null); }}
        onInfo={(a) => { native.appInfo(a.pkg); setMenu(null); }}
        onFolder={(a) => { setMenu(null); setPicking(a); }} /></div>
      </div>
    </div>
  );
});

export default Drawer;

function Skeleton() {
  return (
    <div className="grid grid-cols-4 gap-y-5 px-3">
      {Array.from({ length: 16 }).map((_, i) => (
        <div key={i} className="flex flex-col items-center gap-2">
          <div className="skeleton h-[52px] w-[52px] rounded-[16px]" />
          <div className="skeleton h-2.5 w-12 rounded-full" />
        </div>
      ))}
    </div>
  );
}
