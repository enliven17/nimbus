import { m, useDragControls } from "motion/react";
import { ChevronDown } from "lucide-react";
import { useEffect, useState } from "react";
import { sheetMotion, shouldDismiss } from "../../lib/motion";
import type { Theme } from "../../lib/theme";
import { native } from "../../native";
import KeyRow from "./KeyRow";
import { useXterm } from "./useXterm";

export interface TermSignIn {
  provider: string;
  name: string;
}

/** A command to type once; a new key means type it again. */
export interface TermCommand {
  key: number;
  command: string;
}

interface Props {
  open: boolean;
  onClose: () => void;
  theme: Theme;
  signIn: TermSignIn | null;
  command: TermCommand | null;
}

const HINT_KEY = "orb.termHint";
/** Module level, so a remounted sheet never types the same command twice. */
let sentKey: number | null = null;

/** Full-screen shell into the phone's Linux system. The native session outlives this view, which may unmount when closed. */
export default function TerminalSheet({ open, onClose, theme, signIn, command }: Props) {
  const x = useXterm(theme, open);
  const drag = useDragControls();
  const [hint] = useState(() => localStorage.getItem(HINT_KEY) !== "1");

  useEffect(() => { localStorage.setItem(HINT_KEY, "1"); }, []);

  // Type a requested command once the shell is up; a fresh shell needs a moment to print its prompt
  useEffect(() => {
    if (!command || !x.ready || sentKey === command.key) return;
    sentKey = command.key;
    const id = setTimeout(() => native.termWrite(command.command + "\r"), 400);
    return () => clearTimeout(id);
  }, [command, x.ready]);

  return (
    <m.div
      role="dialog"
      aria-modal="true"
      aria-label="Terminal"
      aria-hidden={!open}
      initial={sheetMotion.initial}
      animate={open ? sheetMotion.animate : sheetMotion.exit}
      transition={sheetMotion.transition}
      drag="y"
      dragListener={false}
      dragControls={drag}
      dragConstraints={{ top: 0, bottom: 0 }}
      dragElastic={{ top: 0, bottom: 0.6 }}
      onDragEnd={(_, info) => shouldDismiss(info) && onClose()}
      className={`fixed inset-0 z-[55] flex flex-col ${open ? "" : "pointer-events-none"}`}
      style={{ background: theme.bg[0], paddingTop: "calc(var(--sat) + 6px)", paddingBottom: "max(var(--sab), var(--ime))" }}
    >
      <div className="flex shrink-0 touch-none items-center gap-2 px-3 pb-2" onPointerDown={(e) => drag.start(e)}>
        <button onClick={onClose} className="grid h-10 w-10 place-items-center rounded-full bg-surface/70" aria-label="Close terminal">
          <ChevronDown className="h-5 w-5" />
        </button>
        <h2 className="text-[15px] font-medium">Terminal</h2>
      </div>

      {signIn ? (
        <div className="mx-3 mb-2 flex items-center gap-3 rounded-[20px] bg-accent/15 py-2 pl-4 pr-2">
          <p className="flex-1 text-[14px]">{`Sign in to ${signIn.name} here, then come back`}</p>
          <button onClick={() => { native.haptic("confirm"); native.loginCheck(signIn.provider); }} className="h-9 rounded-full bg-ink px-4 text-[13px] font-medium text-paper">
            Done
          </button>
        </div>
      ) : hint ? (
        <p className="mx-4 mb-2 text-[13px] text-ink-soft">
          Run <code className="font-mono">claude</code>, <code className="font-mono">codex</code>, or install tools with <code className="font-mono">apk add</code>.
        </p>
      ) : null}

      <div className="relative min-h-0 flex-1 px-2">
        <div ref={x.host} className="h-full w-full" />
        {x.ended && (
          <button onClick={x.restart} className="absolute inset-0 grid place-items-center bg-ink/70 text-[15px] font-medium text-paper">
            Session ended, tap to restart
          </button>
        )}
      </div>

      <KeyRow ctrl={x.ctrl} onCtrl={x.toggleCtrl} onKey={x.send} />
    </m.div>
  );
}
