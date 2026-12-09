import { forwardRef, lazy, Suspense } from "react";

// three.js is a separate chunk: the CSS orb shows on first paint and stays as the fallback
const MarbledFluidOrb = lazy(() => import("./MarbledFluidOrb"));

interface Props {
  size: number;
  busy?: boolean;
  /** Only one orb on screen should animate (the prompt bar's, or setup's); others show a still frame. */
  live?: boolean;
  className?: string;
}

/** The assistant's face. Set `--level` on it (mic loudness) to make it swell. */
const Orb = forwardRef<HTMLDivElement, Props>(function Orb({ size, busy, live = false, className = "" }, ref) {
  return (
    <div ref={ref} aria-hidden className={`orb-shell shrink-0 ${className}`} style={{ width: size, height: size }}>
      <Suspense fallback={<div className="orb h-full w-full" data-busy="false" />}>
        <MarbledFluidOrb size={size} speed={busy ? 2.4 : 1} live={live} />
      </Suspense>
    </div>
  );
});

export default Orb;
