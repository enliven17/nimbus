import { forwardRef } from "react";

/** The assistant's face: pure CSS, so it costs nothing while idle. Set `--level` on it to make it breathe. */
const Orb = forwardRef<HTMLDivElement, { size: number; busy?: boolean; className?: string }>(function Orb({ size, busy, className = "" }, ref) {
  return <div ref={ref} aria-hidden className={`orb shrink-0 ${className}`} data-busy={busy ? "true" : "false"} style={{ width: size, height: size }} />;
});

export default Orb;
