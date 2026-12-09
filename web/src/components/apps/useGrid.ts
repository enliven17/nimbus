import { useEffect, useState } from "react";
import { gridFor } from "../../lib/apps";
import { usePrefs } from "../../lib/prefs";

/** Height of the page indicator under the pages (3px bar plus its margins). */
export const INDICATOR = 20;

/**
 * Columns, rows and icon size that fill the pager area, following the "Icon size" setting.
 * Returns a callback ref: the area only exists while the drawer is open, so it is measured when it mounts.
 */
export function useGrid() {
  const { iconSize } = usePrefs();
  const [el, setEl] = useState<HTMLElement | null>(null);
  const [area, setArea] = useState({ w: 0, h: 0 });
  useEffect(() => {
    if (!el) return;
    const ro = new ResizeObserver(() => setArea((a) => (a.w === el.clientWidth && a.h === el.clientHeight ? a : { w: el.clientWidth, h: el.clientHeight })));
    ro.observe(el);
    return () => ro.disconnect();
  }, [el]);
  // pages have 12px side padding and share the area with the indicator
  const grid = area.w ? gridFor(area.w - 24, area.h - INDICATOR, iconSize) : null;
  return [setEl, grid] as const;
}
