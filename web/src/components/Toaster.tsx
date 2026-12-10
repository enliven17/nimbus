import { AnimatePresence, m } from "motion/react";
import { useToast } from "../lib/toast";

export default function Toaster() {
  const t = useToast();
  return (
    <div className="pointer-events-none fixed inset-x-0 z-[70] flex justify-center px-6" style={{ top: "calc(var(--sat) + 12px)" }} role="status" aria-live="polite">
      <AnimatePresence mode="popLayout">
        {t && (
          <m.p key={t.id} initial={{ opacity: 0, y: -12, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -8 }}
            className="max-w-full rounded-full bg-ink px-4 py-2.5 text-center text-[14px] text-paper shadow-float [overflow-wrap:anywhere]">
            {t.text}
          </m.p>
        )}
      </AnimatePresence>
    </div>
  );
}
