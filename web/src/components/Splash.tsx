import { m } from "motion/react";
import { APP_NAME } from "../brand";
import { softSpring } from "../lib/motion";
import Orb from "./Orb";

export default function Splash() {
  return (
    <m.div initial={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.35 } }} className="fixed inset-0 z-[60] grid place-items-center" style={{ background: "var(--bg-2)" }}>
      <div className="flex flex-col items-center gap-4">
        <m.div initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={softSpring}>
          <Orb size={64} />
        </m.div>
        <m.p initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 }} className="text-[22px] tracking-[-0.02em]">
          {APP_NAME}
        </m.p>
      </div>
    </m.div>
  );
}
