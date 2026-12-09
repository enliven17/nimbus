import { AnimatePresence, LazyMotion, MotionConfig } from "motion/react";
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Backdrop from "./components/Backdrop";
import Drawer from "./components/Drawer";
import Home from "./components/Home";
import PromptBar, { type PromptBarHandle } from "./components/PromptBar";
import Splash from "./components/Splash";
import Toaster from "./components/Toaster";
import type { TermCommand, TermSignIn } from "./components/terminal/TerminalSheet";
import { AgentSheet, preload, SettingsSheet, Setup, TerminalSheet } from "./lazy";
import { usePaused, usePowerSave } from "./lib/lifecycle";
import { useMedia } from "./lib/live";
import { useHomeSeed, useMusicReactive } from "./lib/useAppEffects";
import { useActiveTheme, useThemeTransition } from "./lib/activeTheme";
import { spring } from "./lib/motion";
import { usePrefs } from "./lib/prefs";
import { needsSetup } from "./lib/pure";
import { albumTheme, resolveTheme } from "./lib/theme";
import { useConnect } from "./lib/useConnect";
import { native, on } from "./native";
import type { Run } from "./run";
import { useApps, useBattery, useOrb, useSpeaking, type Login } from "./useOrb";

const loadFeatures = () => import("./lib/motionFeatures").then((r) => r.default);

/** Stays true once it has been true, so a lazy sheet mounts on first use and keeps its exit animation. */
function useLatch(v: boolean) {
  const seen = useRef(false);
  if (v) seen.current = true;
  return seen.current;
}

/** Speaks each finished reply when the user turned that on. */
function useReadAloud(runs: Run[], enabled: boolean) {
  // runs are immutable, so the finished run object itself marks what was already read
  const spoken = useRef<Run | undefined>(runs[runs.length - 1]);
  useEffect(() => {
    const last = runs[runs.length - 1];
    if (!last || last.status !== "done" || spoken.current === last) return;
    spoken.current = last;
    if (enabled && last.text) native.speak(last.text);
  }, [runs, enabled]);
}

/** A provider that signs in from the shell: open the Terminal with its command. */
function useTerminalSignIn(login: Login, providers: { id: string; name: string }[], run: (command: string) => void) {
  const [signIn, setSignIn] = useState<TermSignIn | null>(null);
  useEffect(() => {
    if (login.stage === "terminal") {
      setSignIn({ provider: login.provider, name: providers.find((p) => p.id === login.provider)?.name ?? "your AI" });
      run(login.command);
    } else if (login.stage !== "idle") setSignIn(null);
    // providers only supply the display name
  }, [login, run]);
  return signIn;
}

export default function App() {
  const { state, step, cards, runs, login, running, setLogin, reset } = useOrb();
  const conn = useConnect(state, login, setLogin);
  const apps = useApps();
  const prefs = usePrefs();
  const { m: media } = useMedia();
  const battery = useBattery();
  const albumKey = media.colors?.join() ?? "";
  const target = useMemo(() => (prefs.theme === "album" ? albumTheme(media.colors) : resolveTheme(prefs.theme)), [prefs.theme, albumKey]);
  useThemeTransition(target);
  const theme = useActiveTheme();
  const lifecyclePaused = usePaused();
  const powerSave = usePowerSave();
  const speaking = useSpeaking();
  const [splash, setSplash] = useState(true);
  const [sheet, setSheet] = useState(false);
  const [drawer, setDrawer] = useState(false);
  const [settings, setSettings] = useState(false);
  const [terminal, setTerminal] = useState(false);
  const bar = useRef<PromptBarHandle>(null);

  const openTerminal = useCallback(() => {
    setDrawer(false);
    setTerminal(true);
  }, []);
  const closeDrawer = useCallback(() => setDrawer(false), []);
  const [termCommand, setTermCommand] = useState<TermCommand | null>(null);
  const runInTerminal = useCallback((command: string) => {
    setTermCommand({ key: Date.now(), command });
    openTerminal();
  }, [openTerminal]);
  const signIn = useTerminalSignIn(login, state.providers ?? [], runInTerminal);
  // Providers without a print mode run the prompt in the shell instead
  useEffect(() => on("agent", (e: { type: string; command?: string }) => e.type === "terminal" && e.command && runInTerminal(e.command)), [runInTerminal]);
  useReadAloud(runs, prefs.readAloud);

  useEffect(() => {
    const t = setTimeout(() => {
      setSplash(false);
      preload();
    }, 900);
    return () => clearTimeout(t);
  }, []);

  // Back closes the top layer; Home closes everything
  const layers = useRef({ sheet, drawer, settings, terminal });
  layers.current = { sheet, drawer, settings, terminal };
  useEffect(() => {
    const offBack = on("back", () => {
      const l = layers.current;
      if (l.terminal) setTerminal(false);
      else if (l.settings) setSettings(false);
      else if (l.drawer) setDrawer(false);
      else if (l.sheet) setSheet(false);
      else bar.current?.blur();
    });
    const offHome = on("home", () => {
      setTerminal(false);
      setSettings(false);
      setDrawer(false);
      setSheet(false);
      bar.current?.blur();
    });
    return () => {
      offBack();
      offHome();
    };
  }, []);

  const interactive = !!state.providers?.find((p) => p.selected)?.interactive;
  const ask = useCallback((text: string) => {
    native.stopSpeaking();
    native.ask(text, false);
    if (!interactive) setSheet(true);
  }, [interactive]);

  const setup = needsSetup(state);
  const covered = sheet || drawer || settings || terminal;
  const lastRun = runs[runs.length - 1];
  const steps = lastRun?.steps.length ?? 0;
  const failed = lastRun?.status === "error";
  const selected = state.providers?.find((p) => p.selected);
  const seed = useHomeSeed(covered);
  const reactive = prefs.moveWithMusic && !!media.playing && !setup && !covered && !lifecyclePaused && !powerSave;
  useMusicReactive(reactive);
  const mountAgent = useLatch(sheet);
  const mountSettings = useLatch(settings);
  const mountTerminal = useLatch(terminal);

  return (
    <LazyMotion features={loadFeatures} strict>
    <MotionConfig reducedMotion={powerSave ? "always" : "user"} transition={spring}>
      <div className="relative h-full">
        <Backdrop theme={theme} background={setup ? "gradient" : prefs.background} paused={lifecyclePaused || covered || powerSave} reactive={reactive} />
        {setup ? (
          <Suspense fallback={null}>
            <Setup state={state} step={step} login={login} conn={conn} onOpenTerminal={openTerminal} />
          </Suspense>
        ) : (
          <>
            <Home cards={cards} apps={apps} running={running} failed={failed} steps={steps} claude={selected?.id === "claude"} seed={seed}
              headline={{ provider: selected?.id ?? "", artist: media.playing ? media.artist ?? "" : "", battery: battery.level, charging: battery.charging }}
              onApps={() => setDrawer(true)} onTerminal={openTerminal} onFocusPrompt={() => bar.current?.focus()}
              onSettings={() => setSettings(true)} onOpenRun={() => setSheet(true)} onAsk={ask} />
            <Suspense fallback={null}>
              {mountAgent && (
                <AgentSheet open={sheet} runs={runs} speaking={speaking} onClose={() => setSheet(false)}
                  onNewChat={() => { native.newChat(); reset(); native.haptic(); }} />
              )}
            </Suspense>
            <PromptBar ref={bar} apps={apps} running={running} placeholder={sheet ? "Ask a follow up" : undefined} onSubmit={ask} onStop={() => native.cancel()} />
            <Drawer open={drawer} apps={apps} onClose={closeDrawer} onTerminal={openTerminal} />
            <Suspense fallback={null}>
              {mountSettings && (
                <SettingsSheet open={settings} onClose={() => setSettings(false)} onTerminal={openTerminal}
                  state={state} step={step} login={login} conn={conn} apps={apps} />
              )}
            </Suspense>
          </>
        )}
        <Suspense fallback={null}>
          {mountTerminal && <TerminalSheet open={terminal} onClose={() => setTerminal(false)} theme={target} signIn={signIn} command={termCommand} />}
        </Suspense>
        <Toaster />
        <AnimatePresence>{splash && <Splash />}</AnimatePresence>
      </div>
    </MotionConfig>
    </LazyMotion>
  );
}
