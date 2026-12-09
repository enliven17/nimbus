import { useEffect, useRef } from "react";
import { paginate, type Folder, type Tile } from "../../lib/apps";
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
  onFirstPage: (atFirst: boolean) => void;
}

/** Horizontal pages with native scroll snap; a thin bar shows where you are. */
export default function Pager({ tiles, cols, rows, icon, onLaunch, onMenu, onFolder, onRename, onFirstPage }: Props) {
  const pages = paginate(tiles, cols * rows);
  const bar = useRef<HTMLDivElement>(null);
  // a fresh pager always starts on page one
  useEffect(() => { onFirstPage(true); }, []);

  const onScroll = (e: React.UIEvent<HTMLDivElement>) => {
    const el = e.currentTarget;
    const max = el.scrollWidth - el.clientWidth;
    // right to left layout: scrollLeft runs from 0 down to -max
    const t = max > 0 ? Math.abs(el.scrollLeft) / max : 0;
    onFirstPage(Math.abs(el.scrollLeft) < 8);
    // written straight to the element: scrolling never re-renders the grid
    if (bar.current) bar.current.style.transform = `translateX(${t * (pages.length - 1) * 100}%)`;
  };

  return (
    <div className="flex h-full flex-col">
      {/* Pages run right to left: the drawer came in from the left, so swiping back right to left on page one closes it */}
      <div dir="rtl" onScroll={onScroll} className="no-scrollbar flex min-h-0 flex-1 snap-x snap-mandatory overflow-x-auto overscroll-x-contain">
        {pages.map((page, i) => (
          <div key={i} dir="ltr" className="grid w-full shrink-0 snap-start content-start gap-y-2 px-3" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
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
        <div className="mx-auto mb-1 mt-3 h-[3px] w-24 overflow-hidden rounded-full bg-ink/10" aria-hidden>
          <div ref={bar} className="h-full rounded-full bg-ink/50" style={{ width: `${100 / pages.length}%` }} />
        </div>
      )}
    </div>
  );
}
