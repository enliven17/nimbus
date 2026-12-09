import { AnimatePresence, m } from "motion/react";
import { Music2 } from "lucide-react";
import { useEffect, useState } from "react";

/**
 * Album cover that never goes blank: the previous cover stays until the next one has decoded,
 * then the new one fades in over it. Before any cover, a tile in the album colours.
 */
export default function Art({ src, colors, size }: { src?: string | null; colors?: readonly string[] | null; size: number }) {
  const [shown, setShown] = useState<string | null>(src ?? null);

  useEffect(() => {
    if (!src || src === shown) return;
    let live = true;
    const img = new Image();
    img.src = src;
    // decode() resolves once it can paint without a flash; fall back to onload where it is missing
    (img.decode ? img.decode() : new Promise((r) => (img.onload = r))).then(() => live && setShown(src)).catch(() => live && setShown(src));
    return () => {
      live = false;
    };
  }, [src, shown]);

  const tint = colors && colors.length >= 2 ? `linear-gradient(135deg, ${colors[0]}, ${colors[1]})` : undefined;
  return (
    <div className="relative shrink-0 overflow-hidden rounded-[16px] bg-accent/15" style={{ width: size, height: size, background: tint }}>
      {!shown && <Music2 className="absolute inset-0 m-auto h-6 w-6 text-accent-deep" style={tint ? { color: "white" } : undefined} />}
      <AnimatePresence initial={false}>
        {shown && (
          <m.img key={shown} src={shown} alt="" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.35 }}
            className="absolute inset-0 h-full w-full object-cover" draggable={false} />
        )}
      </AnimatePresence>
    </div>
  );
}
