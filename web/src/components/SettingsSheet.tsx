import { AnimatePresence, motion } from "motion/react";
import { ChevronRight, Home, LogOut } from "lucide-react";
import { native } from "../native";

export default function SettingsSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const isDefault = open && native.isDefaultLauncher();
  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div key="scrim" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} className="fixed inset-0 z-50 bg-ink/20" />
          <motion.div key="panel" initial={{ y: "100%" }} animate={{ y: 0 }} exit={{ y: "100%" }} transition={{ type: "spring", stiffness: 340, damping: 34 }}
            drag="y" dragConstraints={{ top: 0, bottom: 0 }} dragElastic={{ top: 0, bottom: 0.5 }}
            onDragEnd={(_, i) => { if (i.offset.y > 80) onClose(); }}
            className="glass-strong fixed inset-x-0 bottom-0 z-50 rounded-t-[32px] px-4 pt-3" style={{ paddingBottom: "calc(var(--sab) + 20px)" }}>
            <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-ink/15" />
            <h2 className="px-1 text-[22px] tracking-[-0.02em]">Settings</h2>
            <div className="mt-3 overflow-hidden rounded-[24px] bg-white/75">
              <Row icon={<Home className="h-[18px] w-[18px]" />} label="Default home app" value={isDefault ? "Orb" : "Not set"} onClick={() => native.makeDefaultLauncher()} />
              <div className="mx-4 h-px bg-ink/5" />
              <Row icon={<LogOut className="h-[18px] w-[18px]" />} label="Disconnect Claude" onClick={() => { native.signOut(); onClose(); }} />
            </div>
            <p className="mt-4 px-1 text-[12px] text-ink-faint">Orb runs Claude Code in a small Linux system on this phone. Your Claude account pays for the agent; nothing goes through our servers.</p>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}

function Row({ icon, label, value, onClick }: { icon: React.ReactNode; label: string; value?: string; onClick: () => void }) {
  return (
    <button onClick={() => { native.haptic(); onClick(); }} className="flex w-full items-center gap-3 px-4 py-4 text-left active:bg-white">
      <span className="text-ink-soft">{icon}</span>
      <span className="flex-1 text-[15px]">{label}</span>
      {value && <span className="text-[14px] text-ink-faint">{value}</span>}
      <ChevronRight className="h-4 w-4 text-ink-faint" />
    </button>
  );
}
