import { useCallback, useEffect, useReducer, useState } from "react";
import { native, on, type App, type Card, type InstallStep, type Insets, type LoginEvent, type OrbState, type VoiceEvent } from "./native";
import { reduceRuns, type AgentEvent, type Ask, type Run } from "./run";

export type Login = LoginEvent | { stage: "idle"; provider?: string };

function applyInsets(i: Insets) {
  const s = document.documentElement.style;
  s.setProperty("--sat", `${i.top}px`);
  s.setProperty("--sab", `${i.bottom}px`);
  s.setProperty("--ime", `${i.ime ?? 0}px`);
}

export function useOrb() {
  // One state() call at start: it checks files natively and blocks the page while it does
  const [state, setState] = useState<OrbState>(native.state);
  const [step, setStep] = useState<InstallStep | null>(() => state.step);
  const [cards, setCards] = useState<Card[]>(() => native.cards());
  const [runs, dispatch] = useReducer(reduceRuns, []);
  const [login, setLogin] = useState<Login>({ stage: "idle" });

  useEffect(() => {
    applyInsets(native.insets());
    const viewport = window.visualViewport;
    // Chromium can pan the visual viewport to the focused field while the IME animates.
    const updateViewport = () => document.documentElement.style.setProperty("--visual-top", `${viewport?.offsetTop ?? 0}px`);
    updateViewport();
    viewport?.addEventListener("scroll", updateViewport);
    viewport?.addEventListener("resize", updateViewport);
    const offs = [
      on("insets", applyInsets),
      on("state", (s: OrbState) => {
        setState(s);
        if (s.phase !== "installing") setStep(null);
      }),
      on("install", setStep),
      on("cards", setCards),
      on("agent", (e: AgentEvent) => dispatch(e)),
      on("confirm", (e: Partial<Ask> & { id: string; done?: boolean }) => dispatch(e.done ? { type: "confirm_done", id: e.id } : { type: "confirm", ask: toAsk(e) })),
      on("login", (l: LoginEvent) => {
        setLogin(l);
        if (l.stage === "done") setState(native.state());
      }),
      on("resume", () => {
        setState(native.state());
        setCards(native.cards());
      }),
    ];
    return () => {
      viewport?.removeEventListener("scroll", updateViewport);
      viewport?.removeEventListener("resize", updateViewport);
      offs.forEach((off) => off());
    };
  }, []);

  const running = runs.length > 0 && runs[runs.length - 1].status === "working";

  const reset = useCallback(() => dispatch({ type: "reset" }), []);
  const load = useCallback((r: Run[]) => dispatch({ type: "load", runs: r }), []);
  const answer = useCallback((id: string, ok: boolean) => {
    native.haptic(ok ? "confirm" : "reject");
    // recorded first, so the "done" that follows does not read as a timeout
    dispatch({ type: "confirm_answer", id, ok });
    native.confirmAnswer(id, ok);
  }, []);

  return { state, step, cards, runs, login, running, setLogin, reset, load, answer };
}

export const toAsk = (e: Partial<Ask> & { id: string }): Ask =>
  ({ id: e.id, title: e.title ?? "Go ahead?", rows: e.rows ?? [], text: e.text ?? null, button: e.button ?? "Yes" });

/** Runs `fn` once the page is idle (after first paint, or after the return-home animation). */
export const whenIdle = (fn: () => void, timeout = 400) =>
  "requestIdleCallback" in window ? window.requestIdleCallback(fn, { timeout }) : setTimeout(fn, 50);

/** Installed apps, loaded after first paint and refreshed when the launcher comes back. */
export function useApps() {
  const [apps, setApps] = useState<App[] | null>(null);
  const load = useCallback(() => void whenIdle(() => setApps(native.apps())), []);
  useEffect(() => {
    load();
    return on("resume", load);
  }, [load]);
  return apps;
}

export function useBattery() {
  const [battery, setBattery] = useState(() => native.battery());
  useEffect(() => {
    const off = on("resume", () => setBattery(native.battery()));
    const offLive = on("battery", (b) => setBattery(b as ReturnType<typeof native.battery>));
    return () => {
      off();
      offLive();
    };
  }, []);
  return battery;
}

/** The current time, ticking once a minute exactly on the minute (so the clock never shows a stale minute). */
export function useNow() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const tick = () => {
      const d = new Date();
      setNow(d);
      timer = setTimeout(tick, 60_000 - (d.getSeconds() * 1000 + d.getMilliseconds()) + 50);
    };
    timer = setTimeout(tick, 60_000 - (now.getSeconds() * 1000 + now.getMilliseconds()) + 50);
    const off = on("resume", () => {
      clearTimeout(timer);
      tick();
    });
    return () => {
      clearTimeout(timer);
      off();
    };
  }, []);
  return now;
}


/** True while text to speech is reading a reply. */
export function useSpeaking() {
  const [speaking, setSpeaking] = useState(false);
  useEffect(
    () =>
      on("voice", (e: VoiceEvent) => {
        if (e.type === "speaking") setSpeaking(true);
        if (e.type === "spoken") setSpeaking(false);
      }),
    [],
  );
  return speaking;
}
