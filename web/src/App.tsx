import { AnimatePresence, LazyMotion, MotionConfig } from "motion/react";
import { Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import Backdrop from "./components/Backdrop";
import Drawer, { type DrawerHandle } from "./components/Drawer";
import { useDrawerMotion } from "./components/apps/useDrawerMotion";
import Home from "./components/Home";
import PromptBar, { type PromptBarHandle } from "./components/PromptBar";
import Splash from "./components/Splash";
import Toaster from "./components/Toaster";
import ConfirmCard from "./components/ConfirmCard";
import type { TermCommand, TermSignIn } from "./components/terminal/TerminalSheet";
import { AgentPanel, AgentSheet, preload, SettingsSheet, Setup, TerminalSheet } from "./lazy";
import { usePaused, usePowerSave } from "./lib/lifecycle";
import { useMedia } from "./lib/live";
import { useHomeSeed, useMusicReactive } from "./lib/useAppEffects";
import { useActiveTheme, useThemeTransition } from "./lib/activeTheme";
import { spring } from "./lib/motion";
import { useReducedMotion } from "./lib/useReducedMotion";
import { usePrefs } from "./lib/prefs";
import { withPersona } from "./lib/bots";
import { useMood } from "./components/bots/useMood";
import { needsSetup } from "./lib/pure";
import { albumTheme, resolveTheme } from "./lib/theme";
import { useConnect } from "./lib/useConnect";
import { native, on } from "./native";
import type { Run } from "./run";
import { toPlain } from "./lib/markdown";
import { useChats } from "./components/chat/useChats";
import type { AgentView } from "./lib/agents";
import { useApps, useBattery, useOrb, useSpeaking, type Login } from "./useOrb";

const loadFeatures = () => import("./lib/motionFeatures").then((r) => r.default);

/** Stays true once it has been true, so a lazy sheet mounts on first use and keeps its exit animation. */
function useLatch(v: boolean) {
  const seen = useRef(false);
  if (v) seen.current = true;
  return seen.current;
}

/** Like useLatch, but lets go after the layer has been closed for `keep` ms, so its DOM (and xterm) is freed. */
function useMounted(open: boolean, keep = 30_000) {
  const [mounted, setMounted] = useState(open);
  if (open && !mounted) setMounted(true);
  useEffect(() => {
    if (open || !mounted) return;
    const t = setTimeout(() => setMounted(false), keep);
    return () => clearTimeout(t);
  }, [open, mounted, keep]);
  return mounted || open;
}

/** Speaks each finished reply when the user turned that on. */
function useReadAloud(runs: Run[], enabled: boolean) {
  // runs are immutable, so the finished run object itself marks what was already read
  const spoken = useRef<Run | undefined>(runs[runs.length - 1]);
  useEffect(() => {
    const last = runs[runs.length - 1];
    if (!last || last.status !== "done" || spoken.current === last) return;
    spoken.current = last;
    if (enabled && last.text) native.speak(toPlain(last.text));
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
  const { state, step, cards, runs, login, running, setLogin, reset, load, answer } = useOrb();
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
  const [drawer, setDrawer] = useState<"touch" | "keyboard" | null>(null);
  const [settings, setSettings] = useState(false);
  const [terminal, setTerminal] = useState(false);
  const [agentView, setAgentView] = useState<AgentView | null>(null);
  const picker = !!agentView;
  const [promptFocused, setPromptFocused] = useState(false);
  // the chat is plain Nimbus; the bot faces now belong to agents
  const bot = null;
  const bar = useRef<PromptBarHandle>(null);
  const drawerRef = useRef<DrawerHandle>(null);
  const root = useRef<HTMLDivElement>(null);
  const drawerUnderlay = useRef<HTMLDivElement>(null);
  const drawerWasOpen = useRef(false);
  const reducedMotion = useReducedMotion();
  const chats = useChats(runs, running, "", reset, load);

  const openTerminal = useCallback(() => {
    setDrawer(null);
    setTerminal(true);
  }, []);
  const closeDrawer = useCallback(() => setDrawer(null), []);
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
    }, 500);
    return () => clearTimeout(t);
  }, []);

  // Back closes the top layer; Home closes everything
  const layers = useRef({ sheet, drawer, settings, terminal, picker });
  layers.current = { sheet, drawer, settings, terminal, picker };
  useEffect(() => {
    const offBack = on("back", () => {
      const l = layers.current;
      if (l.picker) setAgentView(null);
      else if (l.terminal) setTerminal(false);
      else if (l.settings) setSettings(false);
      else if (l.drawer) drawerRef.current?.back();
      else if (l.sheet) setSheet(false);
      else bar.current?.blur();
    });
    const offHome = on("home", () => {
      setAgentView(null);
      setTerminal(false);
      setSettings(false);
      setDrawer(null);
      setSheet(false);
      bar.current?.blur();
    });
    return () => {
      offBack();
      offHome();
    };
  }, []);

  // The assistant gesture or "Hey Nimbus": show home and start listening
  const setupNow = needsSetup(state);
  useEffect(() => {
    if (setupNow) return;
    const go = () => {
      if (!native.takeAssist()) return;
      setAgentView(null);
      setTerminal(false);
      setSettings(false);
      setDrawer(null);
      bar.current?.listen();
    };
    go();
    return on("assist", go);
  }, [setupNow]);

  const interactive = !!state.providers?.find((p) => p.selected)?.interactive;
  const ask = useCallback((text: string) => {
    native.stopSpeaking();
    native.ask(withPersona(text, bot), false);
    if (!interactive) setSheet(true);
  }, [interactive, bot]);

  const setup = needsSetup(state);
  const covered = sheet || !!drawer || settings || terminal || picker;
  const drawerMotion = useDrawerMotion(root, drawer, setup || sheet || settings || terminal || picker || splash, powerSave || !!reducedMotion, setDrawer);
  useLayoutEffect(() => {
    const underlay = drawerUnderlay.current;
    if (!underlay) return;
    underlay.inert = !!drawer;
    if (!drawer && drawerWasOpen.current && !terminal && !settings && !picker) {
      underlay.querySelector<HTMLElement>("[data-apps-trigger]")?.focus({ preventScroll: true });
    }
    drawerWasOpen.current = !!drawer;
  }, [drawer, setup, terminal, settings, picker]);
  const mood = useMood(runs[runs.length - 1]);
  const lastRun = runs[runs.length - 1];
  const steps = lastRun?.steps.length ?? 0;
  const failed = lastRun?.status === "error";
  const selected = state.providers?.find((p) => p.selected);
  const seed = useHomeSeed(covered);
  const wallpaperPaused = lifecyclePaused || covered || powerSave || promptFocused;
  const reactive = prefs.moveWithMusic && !!media.playing && !setup && !wallpaperPaused;
  useMusicReactive(reactive);
  const mountAgent = useLatch(sheet);
  const mountSettings = useMounted(settings);
  // The shell keeps running natively and replays its recent output when the terminal mounts again
  const mountTerminal = useMounted(terminal);
  const mountAgents = useMounted(picker);

  return (
    <LazyMotion features={loadFeatures} strict>
    <MotionConfig reducedMotion={powerSave || reducedMotion ? "always" : "never"} transition={spring}>
      <div ref={root} className="relative h-full">
        <Backdrop theme={theme} background={setup ? "gradient" : prefs.background} paused={wallpaperPaused} reactive={reactive} />
        {setup ? (
          <Suspense fallback={null}>
            <Setup state={state} step={step} login={login} conn={conn} onOpenTerminal={openTerminal} />
          </Suspense>
        ) : (
          <>
            <div ref={drawerUnderlay} className="h-full">
            <Home cards={cards} apps={apps} running={running} failed={failed} steps={steps} claude={selected?.id === "claude"} seed={seed} chatOpen={sheet}
              headline={{ provider: selected?.id ?? "", artist: media.playing ? media.artist ?? "" : "", battery: battery.level, charging: battery.charging }}
              onApps={(keyboard) => setDrawer(keyboard ? "keyboard" : "touch")} onTerminal={openTerminal} onFocusPrompt={() => { bar.current?.focus(); native.showKeyboard(); }}
              onSettings={() => setSettings(true)} onOpenRun={() => setSheet(true)} onAgent={setAgentView} covered={covered} />
            <Suspense fallback={null}>
              {mountAgent && (
                <AgentSheet open={sheet} runs={runs} speaking={speaking} onClose={() => setSheet(false)}
                  bot={bot}
                  onNewChat={() => { chats.fresh(); native.haptic(); }} chatId={chats.chatId} onOpenChat={chats.open}
                  onAnswer={answer} onEdit={(t) => bar.current?.fill(t)} onRetry={ask} />
              )}
            </Suspense>
            <PromptBar ref={bar} apps={apps} running={running} placeholder={sheet ? "Ask a follow up" : undefined} onSubmit={ask} onStop={() => native.cancel()}
              onFocusChange={setPromptFocused} bot={bot} botMood={mood} botLive={!covered} />
            </div>
            <Drawer ref={drawerRef} open={!!drawer} keyboard={drawer === "keyboard"} {...drawerMotion} apps={apps} onClose={closeDrawer} onTerminal={openTerminal} />
            <Suspense fallback={null}>
              {mountSettings && (
                <SettingsSheet open={settings} onClose={() => setSettings(false)} onTerminal={openTerminal}
                  state={state} step={step} login={login} conn={conn} apps={apps} />
              )}
            </Suspense>
          </>
        )}
        <Suspense fallback={null}>
          {mountAgents && <AgentPanel view={agentView} onView={setAgentView} live={!settings && !terminal} />}
        </Suspense>
        <Suspense fallback={null}>
          {mountTerminal && <TerminalSheet open={terminal} onClose={() => setTerminal(false)} theme={target} signIn={signIn} command={termCommand} />}
        </Suspense>
        <ConfirmCard hidden={sheet && !!lastRun?.confirms?.some((c) => c.state === "waiting")} onAnswer={answer} />
        <Toaster />
        <AnimatePresence>{splash && <Splash />}</AnimatePresence>
      </div>
    </MotionConfig>
    </LazyMotion>
  );
}
