import { AnimatePresence, motion } from "motion/react";
import { ArrowUp, Square } from "lucide-react";
import { forwardRef, useImperativeHandle, useMemo, useRef, useState } from "react";
import { native, type App } from "../native";
import MarbledFluidOrb from "./MarbledFluidOrb";

export interface PromptBarHandle {
  focus: () => void;
  blur: () => void;
}

interface Props {
  apps: App[] | null;
  running: boolean;
  placeholder?: string;
  onSubmit: (text: string) => void;
  onStop: () => void;
}

/** One input for everything: names an app to open it, anything else goes to the agent. */
const PromptBar = forwardRef<PromptBarHandle, Props>(function PromptBar({ apps, running, placeholder = "What do you want?", onSubmit, onStop }, ref) {
  const [text, setText] = useState("");
  const [focused, setFocused] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  useImperativeHandle(ref, () => ({ focus: () => input.current?.focus(), blur: () => input.current?.blur() }));

  const matches = useMemo(() => matchApps(apps ?? [], text), [apps, text]);

  const open = (app: App) => {
    native.haptic();
    native.launch(app.pkg);
    setText("");
    input.current?.blur();
  };

  const submit = () => {
    const t = text.trim();
    if (!t) return;
    // A short query that is an app's name opens it, like a search box would
    const exact = matches.find((a) => a.label.toLowerCase() === t.toLowerCase());
    if (exact && t.split(/\s+/).length <= 3) return open(exact);
    native.haptic("confirm");
    onSubmit(t);
    setText("");
    input.current?.blur();
  };

  return (
    <div className="pb-safe pointer-events-none fixed inset-x-0 bottom-0 z-40 px-4">
      <AnimatePresence>
        {focused && matches.length > 0 && (
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 8 }} transition={{ type: "spring", stiffness: 420, damping: 34 }}
            className="glass-strong pointer-events-auto mb-2 flex gap-1 overflow-x-auto rounded-[24px] p-2 shadow-float no-scrollbar">
            {matches.map((app) => (
              <button key={app.pkg} onPointerDown={(e) => e.preventDefault()} onClick={() => open(app)} className="flex w-[68px] shrink-0 flex-col items-center gap-1 rounded-2xl py-1.5 active:bg-white/70">
                <AppIcon app={app} size={40} />
                <span className="w-full truncate px-1 text-center text-[11px]">{app.label}</span>
              </button>
            ))}
          </motion.div>
        )}
      </AnimatePresence>

      <motion.form layout onSubmit={(e) => { e.preventDefault(); submit(); }}
        className="glass-strong pointer-events-auto flex h-[58px] items-center gap-2 rounded-full pl-2 pr-2 shadow-float">
        <div className="h-[38px] w-[38px] shrink-0 overflow-hidden rounded-full">
          <MarbledFluidOrb size={38} speed={running ? 2.4 : 1} />
        </div>
        <input
          ref={input}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          placeholder={running ? "Working on it..." : placeholder}
          enterKeyHint="send"
          autoComplete="off"
          autoCorrect="on"
          className="h-full min-w-0 flex-1 bg-transparent text-[16px] outline-none placeholder:text-ink-faint"
        />
        <AnimatePresence mode="popLayout" initial={false}>
          {running && !text ? (
            <motion.button key="stop" type="button" initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.6, opacity: 0 }}
              onClick={() => { native.haptic("reject"); onStop(); }} aria-label="Stop"
              className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-ink text-white">
              <Square className="h-3.5 w-3.5 fill-current" />
            </motion.button>
          ) : text ? (
            <motion.button key="send" type="submit" initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.6, opacity: 0 }} aria-label="Send"
              className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-coral text-white">
              <ArrowUp className="h-[18px] w-[18px]" strokeWidth={2.4} />
            </motion.button>
          ) : null}
        </AnimatePresence>
      </motion.form>
    </div>
  );
});

export default PromptBar;

export function matchApps(apps: App[], query: string): App[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const starts = apps.filter((a) => a.label.toLowerCase().startsWith(q));
  const words = apps.filter((a) => !starts.includes(a) && a.label.toLowerCase().split(/\s+/).some((w) => w.startsWith(q)));
  return [...starts, ...words].slice(0, 8);
}

export function AppIcon({ app, size }: { app: App; size: number }) {
  const url = native.iconUrl(app.pkg);
  return url ? (
    <img src={url} alt="" width={size} height={size} loading="lazy" draggable={false} className="rounded-[14px]" style={{ width: size, height: size }} />
  ) : (
    <div className="grid place-items-center rounded-[14px] bg-white text-[15px] font-medium text-coral-deep" style={{ width: size, height: size }}>
      {app.label[0]}
    </div>
  );
}
