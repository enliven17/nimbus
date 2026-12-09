import { motion } from "motion/react";

export default function Splash() {
  return (
    <motion.div initial={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.4 } }} className="fixed inset-0 z-[60] grid place-items-center" style={{ background: "#f6e6dc" }}>
      <div className="flex flex-col items-center gap-4">
        <motion.div initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: "spring", stiffness: 220, damping: 18 }}
          className="h-16 w-16 rounded-full" style={{ background: "radial-gradient(circle at 35% 30%,#fffdf8 0%,#ffaf88 45%,#ff4b6e 80%,#b965d8 100%)" }} />
        <motion.p initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 }} className="text-[22px] tracking-[-0.02em]">orb</motion.p>
      </div>
    </motion.div>
  );
}
