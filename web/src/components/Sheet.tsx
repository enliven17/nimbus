import { AnimatePresence, m, useDragControls } from "motion/react";
import type { ReactNode } from "react";
import { sheetMotion, shouldDismiss } from "../lib/motion";

interface Props {
  open: boolean;
  onClose: () => void;
  /** Rendered in the draggable top area, under the grab handle. */
  header?: ReactNode;
  children: ReactNode;
  /** Full height sheet instead of one that fits its content. */
  full?: boolean;
  /** Dim the screen behind the sheet. */
  scrim?: boolean;
  z?: string;
  label: string;
}

/** Bottom sheet with one enter/exit and drag-to-dismiss from its header (so content can scroll freely). */
export default function Sheet({ open, onClose, header, children, full, scrim, z = "z-50", label }: Props) {
  const drag = useDragControls();
  return (
    <AnimatePresence>
      {open && (
        <>
          {scrim && (
            <m.div key="scrim" data-own-swipe initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} className={`fixed inset-0 bg-ink/15 backdrop-blur-[12px] ${z}`} />
          )}
          <m.div
            key="sheet"
            data-own-swipe
            role="dialog"
            tabIndex={-1}
            aria-modal="true"
            aria-label={label}
            {...sheetMotion}
            drag="y"
            dragListener={false}
            dragControls={drag}
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0, bottom: 0.6 }}
            onDragEnd={(_, info) => shouldDismiss(info) && onClose()}
            className={`glass-strong fixed inset-x-0 bottom-0 mx-auto flex w-full flex-col rounded-t-[32px] tab:max-w-[560px] ${full ? "top-0 tab:top-[4vh] tab:rounded-[32px] tab:bottom-[4vh]" : "max-h-[92%]"} ${z}`}
            style={{ paddingTop: full ? "calc(var(--sat) + 6px)" : 10 }}
          >
            <div className="shrink-0 touch-none" onPointerDown={(e) => drag.start(e)}>
              <div className="mx-auto mt-1 h-1 w-10 rounded-full bg-ink/15" />
              {header}
            </div>
            {children}
          </m.div>
        </>
      )}
    </AnimatePresence>
  );
}
