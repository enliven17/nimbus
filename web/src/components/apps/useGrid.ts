import { useEffect, useState, type RefObject } from "react";

/** Columns and rows that fit the pager, so phones get 4x5 and tablets get more per page. */
export function useGrid(ref: RefObject<HTMLElement>) {
  const [grid, setGrid] = useState({ cols: 4, rows: 5, icon: 52 });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      const w = el.clientWidth;
      const h = el.clientHeight;
      if (!w || !h) return;
      const cols = Math.min(8, Math.max(4, Math.floor(w / 88)));
      const icon = Math.round(Math.min(60, Math.max(44, (w / cols) * 0.6)));
      const rows = Math.max(3, Math.floor(h / (icon + 44)));
      setGrid((g) => (g.cols === cols && g.rows === rows && g.icon === icon ? g : { cols, rows, icon }));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref]);
  return grid;
}
