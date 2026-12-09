/** One spring for the whole app, so every surface moves the same way. */
import type { PanInfo, Transition } from "motion/react";

export const spring: Transition = { type: "spring", stiffness: 380, damping: 34, mass: 1 };
export const softSpring: Transition = { type: "spring", stiffness: 260, damping: 30 };

/** Sheets slide up from the bottom and leave the same way. */
export const sheetMotion = {
  initial: { y: "100%" },
  animate: { y: 0 },
  exit: { y: "100%" },
  transition: spring,
} as const;

export const fadeUp = {
  initial: { opacity: 0, y: 10 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, y: 8 },
} as const;

/** Dismiss when pulled far enough or flicked fast enough. */
export function shouldDismiss(info: Pick<PanInfo, "offset" | "velocity">, distance = 120): boolean {
  return info.offset.y > distance || info.velocity.y > 600;
}
