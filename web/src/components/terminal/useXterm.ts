import { FitAddon } from "@xterm/addon-fit";
import { WebLinksAddon } from "@xterm/addon-web-links";
import { Terminal, type ITheme } from "@xterm/xterm";
import "@xterm/xterm/css/xterm.css";
import { useEffect, useRef, useState } from "react";
import { decodeBase64, withCtrl } from "../../lib/pure";
import type { Theme } from "../../lib/theme";
import { native, on, type TermEvent } from "../../native";

export function xtermTheme(t: Theme): ITheme {
  return { background: t.bg[0], foreground: t.ink, cursor: t.accent, cursorAccent: t.bg[0], selectionBackground: `${t.accent}55` };
}

/** One xterm bound to the native pty: bytes in, keystrokes out, size kept in sync. */
export function useXterm(theme: Theme, active: boolean) {
  const host = useRef<HTMLDivElement>(null);
  const term = useRef<Terminal>();
  const ctrlRef = useRef(false);
  const [ctrl, setCtrlState] = useState(false);
  const [ended, setEnded] = useState(false);
  const [ready, setReady] = useState(false);

  const setCtrl = (v: boolean) => {
    ctrlRef.current = v;
    setCtrlState(v);
  };

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const t = new Terminal({ fontFamily: '"Roboto Mono", ui-monospace, monospace', fontSize: 13, theme: xtermTheme(theme), cursorBlink: true, scrollback: 3000 });
    const fit = new FitAddon();
    t.loadAddon(fit);
    // CLIs print sign-in pages as links (no browser in the guest), so make them tappable
    t.loadAddon(new WebLinksAddon((_, uri) => native.openUrl(uri)));
    t.open(el);
    fit.fit();
    term.current = t;
    native.termOpen(t.cols, t.rows);
    setReady(true);

    const typed = t.onData((d) => {
      native.termWrite(ctrlRef.current ? withCtrl(d) : d);
      if (ctrlRef.current) setCtrl(false);
    });
    const resized = t.onResize(({ cols, rows }) => native.termResize(cols, rows));
    const off = on("term", (e: TermEvent) => {
      if (e.type === "data") t.write(decodeBase64(e.data));
      else setEnded(true);
    });
    const ro = new ResizeObserver(() => el.clientWidth > 0 && fit.fit());
    ro.observe(el);
    return () => {
      ro.disconnect();
      off();
      typed.dispose();
      resized.dispose();
      t.dispose();
    };
    // the terminal is created once; theme changes are applied below
  }, []);

  useEffect(() => {
    if (term.current) term.current.options.theme = xtermTheme(theme);
  }, [theme]);

  useEffect(() => {
    const t = term.current;
    if (!t) return;
    t.options.cursorBlink = active;
    if (active) t.focus();
    else t.blur();
  }, [active]);

  const restart = () => {
    const t = term.current;
    if (!t) return;
    t.reset();
    setEnded(false);
    native.termOpen(t.cols, t.rows);
    t.focus();
  };

  const send = (seq: string) => native.termWrite(seq);

  return { host, ready, ended, restart, send, ctrl, toggleCtrl: () => setCtrl(!ctrlRef.current) };
}
