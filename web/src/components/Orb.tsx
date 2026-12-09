import { forwardRef, lazy, Suspense } from "react";

// three.js is a separate chunk: the CSS orb shows on first paint and stays as the fallback
const MarbledFluidOrb = lazy(() => import("./MarbledFluidOrb"));

/** The assistant's face. Set `--level` on it (mic loudness) to make it swell. */
const Orb = forwardRef<HTMLDivElement, { size: number; busy?: boolean; className?: string }>(function Orb({ size, busy, className = "" }, ref) {
  return (
    <div ref={ref} aria-hidden className={`orb-shell shrink-0 ${className}`} style={{ width: size, height: size }}>
      <Suspense fallback={<div className="orb h-full w-full" data-busy={busy ? "true" : "false"} />}>
        <MarbledFluidOrb size={size} speed={busy ? 2.4 : 1} />
      </Suspense>
    </div>
  );
});

export default Orb;
