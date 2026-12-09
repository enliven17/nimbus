import { forwardRef, lazy, Suspense, useState } from "react";

// three.js is a separate chunk: the CSS orb shows on first paint and stays as the fallback
const MarbledFluidOrb = lazy(() => import("./MarbledFluidOrb"));

interface Props {
  size: number;
  busy?: boolean;
  /** Animate. Off holds a still frame; only one orb on screen should move (the prompt bar's, or setup's). */
  live?: boolean;
  /** Also animate for this many ms after appearing. */
  intro?: number;
  className?: string;
}

/** The assistant's face. Set `--level` on it (mic loudness) to make it swell. */
const Orb = forwardRef<HTMLDivElement, Props>(function Orb({ size, busy, live = false, intro = 0, className = "" }, ref) {
  // The last WebGL frame, shown underneath so a released context looks the same until it is rebuilt
  const [poster, setPoster] = useState<string>();
  return (
    <div ref={ref} aria-hidden className={`orb-shell shrink-0 rounded-full bg-cover ${className}`}
      style={{ width: size, height: size, backgroundImage: poster ? `url(${poster})` : undefined }}>
      <Suspense fallback={<div className="orb h-full w-full" data-busy="false" />}>
        <MarbledFluidOrb size={size} speed={busy ? 2.4 : 1} live={live} intro={intro} onPoster={setPoster} />
      </Suspense>
    </div>
  );
});

export default Orb;
