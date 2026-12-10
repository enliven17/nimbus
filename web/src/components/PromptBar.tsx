import { ArrowUp, Mic, Square } from "lucide-react";
import { forwardRef, useImperativeHandle, useMemo, useRef, useState } from "react";
import { launchApp } from "../lib/launchApp";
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
  onFocusChange: (focused: boolean) => void;
  /** A chosen Nimbus Bot shows its face here instead of the orb. */
  bot?: Bot | null;
  botMood?: Mood;
  botLive?: boolean;
}

const PromptBar = forwardRef<PromptBarHandle, Props>(function PromptBar({ apps, running, placeholder = "Search apps or ask AI", onSubmit, onStop, onFocusChange, bot, botMood, botLive = false }, ref) {
  const [text, setText] = useState("");
  const [focused, setFocused] = useState(false);
  const [selection, setSelection] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const orb = useRef<HTMLDivElement>(null);
  const matches = useMemo(() => matchApps(apps ?? [], text), [apps, text]);
  const selected = matches[Math.min(selection, matches.length - 1)];

  const update = (value: string) => { setText(value); setSelection(0); };
  const finish = () => {
    update("");
    (document.activeElement as HTMLElement | null)?.blur();
    focus(false);
  };
  const focus = (next: boolean) => {
    setFocused(next);
    onFocusChange(next);
  };

  const open = (app: App) => {
    if (launchApp(app)) finish();
  };

  const ask = (value = text) => {
    const t = value.trim();
    if (!t || running) return;
    native.haptic("confirm");
    onSubmit(t);
    finish();
  };

  const voice = useVoice({ onPartial: update, onFinal: (value) => {
    const exact = matchApps(apps ?? [], value)[0];
    if (exact?.label.toLowerCase() === value.trim().toLowerCase()) open(exact);
    else ask(value);
  }, levelTarget: orb });
  useImperativeHandle(ref, () => ({
    focus: () => input.current?.focus(),
    blur: () => input.current?.blur(),
    listen: () => { if (voice.available && !voice.listening) voice.start(); },
    fill: (t: string) => { update(t); input.current?.focus(); },
  }));
  const mic = usePress({
    onTap: () => (voice.listening ? voice.stop() : voice.start()),
    onLong: voice.start,
    onLongEnd: voice.stop,
  });

  const showMatches = focused && !!selected;
  const action = running ? "stop" : text.trim() && !voice.listening ? "send" : voice.available ? "mic" : null;
  const submit = () => { if (showMatches) open(selected); else ask(); };

  return (
    <div className="prompt-position pointer-events-none fixed inset-x-0 bottom-0 z-40 mx-auto max-w-[720px] px-4"
      onFocus={() => focus(true)} onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) focus(false); }}>
        {showMatches && (
          <div id="prompt-apps" className="glass-strong no-scrollbar pointer-events-auto mb-2 flex gap-1 overflow-x-auto rounded-[24px] p-2 shadow-float">
            {matches.map((app) => (
              <button key={app.pkg} aria-label={`Open ${app.label}`} aria-current={app === selected ? "true" : undefined}
                title={app.label} onMouseDown={(e) => e.preventDefault()} onClick={() => open(app)}
                className={`flex min-w-0 max-w-40 shrink-0 items-center gap-2 rounded-2xl p-2.5 text-left text-[13px] active:bg-ink/10 ${app === selected ? "bg-ink/10" : ""}`}>
                <AppIcon app={app} size={24} />
                <span className="min-w-0 truncate">Open {app.label}</span>
                {app === selected && <span aria-hidden className="text-ink-faint">↵</span>}
              </button>
            ))}
          </div>
        )}

      <form onSubmit={(e) => { e.preventDefault(); submit(); }}
        className="glass-strong pointer-events-auto flex h-[58px] items-center gap-2 rounded-full pl-2 pr-2 shadow-float">
        {bot ? (
          <div ref={orb} className="grid h-[38px] w-[46px] shrink-0 place-items-center"><BotAvatar bot={bot} mood={botMood} size={8} live={botLive} /></div>
        ) : (
          <Orb ref={orb} size={38} busy={running || voice.listening} live={botLive} />
        )}
        <input
          ref={input}
          value={text}
          onChange={(e) => update(e.target.value)}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing || e.keyCode === 229) return;
            if (e.key === "Enter") {
              e.preventDefault();
              submit();
              return;
            }
            if (!showMatches || (e.key !== "ArrowUp" && e.key !== "ArrowDown")) return;
            e.preventDefault();
            const next = (selection + (e.key === "ArrowDown" ? 1 : matches.length - 1)) % matches.length;
            setSelection(next);
            document.getElementById("prompt-apps")?.children[next]?.scrollIntoView({ block: "nearest", inline: "nearest" });
          }}
          placeholder={voice.listening ? "Listening…" : running ? "Working on it…" : placeholder}
          aria-label="Ask your AI or open an app"
          aria-describedby={showMatches ? "prompt-current-action" : undefined}
          // Changing the IME action while a suggestion appears can reset keyboard composition.
          enterKeyHint="enter"
          autoComplete="off"
          autoCorrect="on"
          className="h-full min-w-0 flex-1 bg-transparent text-[16px] outline-none placeholder:text-ink-faint"
        />
          {showMatches && <span id="prompt-current-action" className="sr-only">Enter opens {selected.label}.</span>}
          {action === "stop" && (
            <button type="button" onClick={() => { native.haptic("reject"); onStop(); }} aria-label="Stop"
              className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-ink text-paper">
              <Square className="h-3.5 w-3.5 fill-current" />
            </button>
          )}
          {action === "send" && (
            <button type="button" aria-label="Ask AI" onClick={() => ask()}
              className={`grid h-12 shrink-0 place-items-center rounded-full bg-ink text-paper ${showMatches ? "px-3 text-[13px] font-medium" : "w-12"}`}>
              {showMatches ? "Ask AI" : <ArrowUp className="h-[18px] w-[18px]" strokeWidth={2.4} />}
            </button>
          )}
          {action === "mic" && (
            <button type="button" {...mic} aria-label={voice.listening ? "Stop listening" : "Speak. Hold to talk"} aria-pressed={voice.listening}
              className={`grid h-12 w-12 shrink-0 touch-none place-items-center rounded-full ${voice.listening ? "bg-ink text-paper" : "bg-surface/70"}`}>
              <Mic className="h-[18px] w-[18px]" strokeWidth={2} />
            </button>
          )}
      </form>
    </div>
  );
});

export default PromptBar;

export function matchApps(apps: App[], query: string): App[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const exact = apps.filter((a) => a.label.toLowerCase() === q);
  const starts = apps.filter((a) => a.label.toLowerCase().startsWith(q) && !exact.includes(a));
  const words = apps.filter((a) => !exact.includes(a) && !starts.includes(a) && a.label.toLowerCase().split(/\s+/).some((w) => w.startsWith(q)));
  return [...exact, ...starts, ...words].slice(0, 8);
}

