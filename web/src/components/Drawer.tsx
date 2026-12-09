import { AnimatePresence, m } from "motion/react";
import { Search, SquareTerminal, X } from "lucide-react";
import { flushSync } from "react-dom";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { addToDock, buildTiles, launchCounts, recordLaunch, type Folder } from "../lib/apps";
import { classifySwipe } from "../lib/gesture";
import { spring } from "../lib/motion";
import { getPrefs, setPrefs, usePrefs } from "../lib/prefs";
import { native, type App } from "../native";
import { AppMenu, FolderMenu, FolderPicker, FolderSheet } from "./apps/FolderSheet";
import Pager from "./apps/Pager";
import { AppTile } from "./apps/Tiles";
import { useGrid } from "./apps/useGrid";
import { useDock } from "./home/Dock";

interface Props {
  open: boolean;
  apps: App[] | null;
  onClose: () => void;
  onTerminal: () => void;
}

/** All apps: slides in from the left, your folders first, then by how often you open them. */
export default function Drawer({ open, apps, onClose, onTerminal }: Props) {
  const [q, setQ] = useState("");
  const [folder, setFolder] = useState<Folder | null>(null);
  const [folderMenu, setFolderMenu] = useState<Folder | null>(null);
  const [menu, setMenu] = useState<App | null>(null);
  const [picking, setPicking] = useState<App | null>(null);
  const { folders } = usePrefs();
  const search = useSearchGuard(open);
  const dock = useDock(apps);
  const [area, measured] = useGrid();
  // first frame before the area is measured
  const grid = measured ?? { cols: 4, rows: 5, icon: 56 };
  const firstPage = useRef(true);
  const swipe = useRef<{ x: number; y: number } | null>(null);

  // Counts are read when the drawer opens, so the order does not shuffle under your finger
  const tiles = useMemo(() => buildTiles(apps ?? [], launchCounts(), folders), [apps, folders, open]);
  const query = q.trim().toLowerCase();
  const found = useMemo(() => (query ? (apps ?? []).filter((a) => a.label.toLowerCase().includes(query)) : []), [apps, query]);

  const launch = useCallback((app: App) => {
    native.haptic();
    recordLaunch(app.pkg);
    native.launch(app.pkg);
    setQ("");
    setFolder(null);
    onClose();
  }, [onClose]);

  const close = () => {
    setQ("");
    onClose();
  };

  return (
    <>
      <AnimatePresence>
        {open && (
          <m.div
            role="dialog"
            aria-modal="true"
            aria-label="Apps"
            initial={{ x: "-100%" }}
            animate={{ x: 0 }}
            exit={{ x: "-100%" }}
            transition={spring}
            className="glass-strong fixed inset-0 z-50 flex flex-col"
            style={{ paddingTop: "calc(var(--sat) + 10px)", paddingBottom: "calc(var(--sab) + 12px)" }}
            onTouchStart={(e) => (swipe.current = e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null)}
            onTouchEnd={(e) => {
              const s = swipe.current;
              const t = e.changedTouches[0];
              swipe.current = null;
              // Right to left on the first page closes, mirroring the swipe that opened it
              if (s && t && firstPage.current && !query && classifySwipe(s, { x: t.clientX, y: t.clientY }, window.innerWidth) === "left") close();
            }}
          >
            <div className="mx-auto flex w-full max-w-[960px] items-center gap-2 px-4">
              <label className="flex h-12 flex-1 items-center gap-2 rounded-full bg-surface/80 px-4">
                <Search className="h-4 w-4 text-ink-faint" />
                <input ref={search.ref} {...search.props} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search apps" autoComplete="off" aria-label="Search apps"
                  className="h-full min-w-0 flex-1 bg-transparent text-[16px] outline-none placeholder:text-ink-faint"
                  onKeyDown={(e) => { if (e.key === "Enter" && found[0]) launch(found[0]); }} />
              </label>
              <button onClick={() => { native.haptic(); onTerminal(); }} className="grid h-12 w-12 place-items-center rounded-full bg-surface/80" aria-label="Terminal">
                <SquareTerminal className="h-5 w-5" strokeWidth={1.8} />
              </button>
              <button onClick={close} className="grid h-12 w-12 place-items-center rounded-full bg-surface/80" aria-label="Close">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div ref={area} className="mx-auto mt-4 min-h-0 w-full max-w-[960px] flex-1">
              {apps === null ? (
                <Skeleton />
              ) : !measured ? null : query ? (
                found.length ? (
                  <div className="no-scrollbar grid h-full content-start gap-y-2 overflow-y-auto px-3" style={{ gridTemplateColumns: `repeat(${grid.cols}, minmax(0, 1fr))` }}>
                    {found.map((a) => <AppTile key={a.pkg} app={a} size={grid.icon} onLaunch={launch} onMenu={setMenu} />)}
                  </div>
                ) : (
                  <p className="mt-10 text-center text-[15px] text-ink-soft">No apps match "{q}"</p>
                )
              ) : (
                <Pager tiles={tiles} {...grid} onLaunch={launch} onMenu={setMenu} onFolder={setFolder} onRename={setFolderMenu} onFirstPage={(v) => (firstPage.current = v)} />
              )}
            </div>
          </m.div>
        )}
      </AnimatePresence>
      <FolderSheet folder={folder} onClose={() => setFolder(null)} onLaunch={launch} onMenu={setMenu} />
      <FolderMenu folder={folderMenu} onClose={() => setFolderMenu(null)} />
      <FolderPicker app={picking} onClose={() => setPicking(null)} />
      <AppMenu app={menu} onClose={() => setMenu(null)}
        onDock={(a) => { native.haptic("confirm"); setPrefs({ dock: addToDock(getPrefs().dock.length ? getPrefs().dock : dock, a.pkg) }); setMenu(null); }}
        onInfo={(a) => { native.appInfo(a.pkg); setMenu(null); }}
        onFolder={(a) => { setMenu(null); setPicking(a); }} />
    </>
  );
}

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

/**
 * The tap or swipe that opens the drawer can land a ghost click on the search field and pop the keyboard.
 * So the field stays read only until a deliberate tap on it, well after the drawer finished opening.
 */
function useSearchGuard(open: boolean) {
  const ref = useRef<HTMLInputElement>(null);
  const [armed, setArmed] = useState(false);
  const openedAt = useRef(0);
  useEffect(() => {
    if (!open) return;
    openedAt.current = Date.now();
    setArmed(false);
    (document.activeElement as HTMLElement | null)?.blur();
  }, [open]);
  const props = armed
    ? {}
    : {
        readOnly: true,
        inputMode: "none" as const,
        onFocus: (e: React.FocusEvent<HTMLInputElement>) => e.currentTarget.blur(),
        onPointerUp: () => {
          if (Date.now() - openedAt.current < 400) return;
          // drop readOnly right now and focus inside the same tap, so Android shows the keyboard
          flushSync(() => setArmed(true));
          ref.current?.focus();
        },
      };
  return { ref, props };
}
