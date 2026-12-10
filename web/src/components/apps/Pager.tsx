import { useLayoutEffect, useRef } from "react";
import { pageFraction, paginate, type Folder, type Tile } from "../../lib/apps";
import type { App } from "../../native";
import { AppTile, FolderTile } from "./Tiles";

interface Props {
  tiles: Tile[];
  cols: number;
  rows: number;
  icon: number;
  onLaunch: (a: App) => void;
  onMenu: (a: App) => void;
  onFolder: (f: Folder) => void;
  onRename: (f: Folder) => void;
}

/** Horizontal pages with native scroll snap; a thin bar shows where you are. */
export default function Pager({ tiles, cols, rows, icon, onLaunch, onMenu, onFolder, onRename }: Props) {
  const pages = paginate(tiles, cols * rows);
  const bar = useRef<HTMLDivElement>(null);
  const scroller = useRef<HTMLDivElement>(null);

  // Page one sits on the right (pages run right to left), so the thumb starts at the right end and moves left.
  // Written straight to the element: scrolling never re-renders the grid.
  const sync = () => {
    const el = scroller.current;
    if (!el) return;
    const t = pageFraction(el.scrollLeft, el.scrollWidth, el.clientWidth);
    el.style.touchAction = Math.abs(el.scrollLeft) <= 1 ? "pan-left pinch-zoom" : "pan-x pinch-zoom";
    if (bar.current) bar.current.style.transform = `translateX(${-t * (pages.length - 1) * 100}%)`;
  };
  // on open, after search clears (a fresh pager) and when the page count changes
  useLayoutEffect(sync, [pages.length]);

  return (
    <div className="flex h-full flex-col">
      {/* Pages run right to left: the drawer came in from the left, so swiping back right to left on page one closes it */}
      <div ref={scroller} data-drawer-pager dir="rtl" onScroll={sync} className="no-scrollbar flex min-h-0 flex-1 snap-x snap-mandatory overflow-x-auto overscroll-x-contain">
        {pages.map((page, i) => (
          <div key={i} dir="ltr" className="grid h-full w-full shrink-0 snap-start px-3" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, gridTemplateRows: `repeat(${rows}, minmax(0, 1fr))` }}>
            {page.map((t) =>
              t.kind === "folder" ? (
                <FolderTile key={`f-${t.id}`} folder={t} size={icon} onOpen={onFolder} onRename={onRename} />
              ) : (
                <AppTile key={t.app.pkg} app={t.app} size={icon} onLaunch={onLaunch} onMenu={onMenu} />
              ),
            )}
          </div>
        ))}
      </div>
      {pages.length > 1 && (
        <div className="mx-auto flex h-[20px] w-24 shrink-0 items-center" aria-hidden>
          <div className="flex h-[3px] w-full justify-end overflow-hidden rounded-full bg-ink/10">
            <div ref={bar} className="h-full rounded-full bg-ink/50" style={{ width: `${100 / pages.length}%` }} />
          </div>
        </div>
      )}
      {pages.length <= 1 && <div className="h-[20px] shrink-0" aria-hidden />}
    </div>
  );
}
