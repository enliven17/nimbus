import { AnimatePresence, m } from "motion/react";
import { ArrowUp, Mic, Square } from "lucide-react";
import { forwardRef, useImperativeHandle, useMemo, useRef, useState } from "react";
import { spring } from "../lib/motion";
import { usePress } from "../lib/usePress";
import { useVoice } from "../lib/useVoice";
import { native, type App } from "../native";
import AppIcon from "./AppIcon";
import Orb from "./Orb";
import BotAvatar from "./bots/BotAvatar";
import type { Mood } from "../lib/avatar";
import type { Bot } from "../lib/bots";

export interface PromptBarHandle {
  focus: () => void;
  blur: () => void;
  /** Starts voice input, as the mic button does. */
  listen: () => void;
  /** Puts text in the box to edit and resend. */
  fill: (text: string) => void;
}

interface Props {
  apps: App[] | null;
  running: boolean;
  placeholder?: string;
  onSubmit: (text: string) => void;
  onStop: () => void;
  /** A chosen Nimbus Bot shows its face here instead of the orb. */
  bot?: Bot | null;
  botMood?: Mood;
  botLive?: boolean;
}

const pop = { initial: { scale: 0.6, opacity: 0 }, animate: { scale: 1, opacity: 1 }, exit: { scale: 0.6, opacity: 0 } };

/** One input for everything: names an app to open it, anything else goes to the AI. Voice too. */
const PromptBar = forwardRef<PromptBarHandle, Props>(function PromptBar({ apps, running, placeholder = "What do you want?", onSubmit, onStop, bot, botMood, botLive = false }, ref) {
  const [text, setText] = useState("");
  const [focused, setFocused] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const orb = useRef<HTMLDivElement>(null);
  const matches = useMemo(() => matchApps(apps ?? [], text), [apps, text]);

  const open = (app: App) => {
    native.haptic();
    native.launch(app.pkg);
    setText("");
    input.current?.blur();
  };

  const submit = (value = text) => {
    const t = value.trim();
    if (!t) return;
    // A short query that is an app's name opens it, like a search box would
    const exact = matchApps(apps ?? [], t).find((a) => a.label.toLowerCase() === t.toLowerCase());
    if (exact && t.split(/\s+/).length <= 3) return open(exact);
    native.haptic("confirm");
    onSubmit(t);
    setText("");
    input.current?.blur();
  };

  const voice = useVoice({ onPartial: setText, onFinal: submit, levelTarget: orb });
  useImperativeHandle(ref, () => ({
    focus: () => input.current?.focus(),
    blur: () => input.current?.blur(),
    listen: () => { if (voice.available && !voice.listening) voice.start(); },
    fill: (t: string) => { setText(t); input.current?.focus(); },
  }));
  const mic = usePress({
    onTap: () => (voice.listening ? voice.stop() : voice.start()),
    onLong: voice.start,
    onLongEnd: voice.stop,
  });

  const action = running && !text ? "stop" : text && !voice.listening ? "send" : voice.available ? "mic" : null;

  return (
    <div className="pb-safe pointer-events-none fixed inset-x-0 bottom-0 z-40 mx-auto max-w-[720px] px-4">
      <AnimatePresence>
        {focused && matches.length > 0 && (
          <m.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 8 }} transition={spring}
            className="glass-strong no-scrollbar pointer-events-auto mb-2 flex gap-1 overflow-x-auto rounded-[24px] p-2 shadow-float">
            {matches.map((app) => (
              <button key={app.pkg} onPointerDown={(e) => e.preventDefault()} onClick={() => open(app)} className="flex w-[68px] shrink-0 flex-col items-center gap-1 rounded-2xl py-1.5 active:bg-surface/70">
                <AppIcon app={app} size={40} />
                <span className="w-full truncate px-1 text-center text-[11px]">{app.label}</span>
              </button>
            ))}
          </m.div>
        )}
      </AnimatePresence>

      <m.form animate={{ y: focused ? -4 : 0, scale: voice.listening ? 1.02 : 1 }} transition={spring}
        onSubmit={(e) => { e.preventDefault(); submit(); }}
        className="glass-strong pointer-events-auto flex h-[58px] items-center gap-2 rounded-full pl-2 pr-2 shadow-float">
        {bot ? (
          <div ref={orb} className="grid h-[38px] w-[46px] shrink-0 place-items-center"><BotAvatar bot={bot} mood={botMood} size={8} live={botLive} /></div>
        ) : (
          <Orb ref={orb} size={38} busy={running || voice.listening} live />
        )}
        <input
          ref={input}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          placeholder={voice.listening ? "Listening…" : running ? "Working on it…" : placeholder}
          aria-label="Ask your AI or open an app"
          enterKeyHint="send"
          autoComplete="off"
          autoCorrect="on"
          className="h-full min-w-0 flex-1 bg-transparent text-[16px] outline-none placeholder:text-ink-faint"
        />
        <AnimatePresence mode="popLayout" initial={false}>
          {action === "stop" && (
            <m.button key="stop" type="button" {...pop} onClick={() => { native.haptic("reject"); onStop(); }} aria-label="Stop"
              className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-ink text-paper">
              <Square className="h-3.5 w-3.5 fill-current" />
            </m.button>
          )}
          {action === "send" && (
            <m.button key="send" type="submit" {...pop} aria-label="Send" className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-accent text-white">
              <ArrowUp className="h-[18px] w-[18px]" strokeWidth={2.4} />
            </m.button>
          )}
          {action === "mic" && (
            <m.button key="mic" type="button" {...pop} {...mic} aria-label={voice.listening ? "Stop listening" : "Speak. Hold to talk"} aria-pressed={voice.listening}
              className={`grid h-10 w-10 shrink-0 touch-none place-items-center rounded-full ${voice.listening ? "bg-accent text-white" : "bg-surface/70"}`}>
              <Mic className="h-[18px] w-[18px]" strokeWidth={2} />
            </m.button>
          )}
        </AnimatePresence>
      </m.form>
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

