import { useCallback, useEffect, useReducer, useState } from "react";
import { native, on, type App, type Card, type InstallStep, type Insets, type LoginEvent, type Media, type OrbState, type VoiceEvent } from "./native";
import { reduceRuns, type AgentEvent } from "./run";

export type Login = LoginEvent | { stage: "idle"; provider?: string };

function applyInsets(i: Insets) {
  const s = document.documentElement.style;
  s.setProperty("--sat", `${i.top}px`);
  s.setProperty("--sab", `${i.bottom}px`);
  s.setProperty("--ime", `${i.ime ?? 0}px`);
}

export function useOrb() {
  const [state, setState] = useState<OrbState>(() => native.state());
  const [step, setStep] = useState<InstallStep | null>(() => native.state().step);
  const [cards, setCards] = useState<Card[]>(() => native.cards());
  const [runs, dispatch] = useReducer(reduceRuns, []);
  const [login, setLogin] = useState<Login>({ stage: "idle" });

  useEffect(() => {
    applyInsets(native.insets());
    const offs = [
      on("insets", applyInsets),
      on("state", (s: OrbState) => {
        setState(s);
        if (s.phase !== "installing") setStep(null);
      }),
      on("install", setStep),
      on("cards", setCards),
      on("agent", (e: AgentEvent) => dispatch(e)),
      on("login", (l: LoginEvent) => {
        setLogin(l);
        if (l.stage === "done") setState(native.state());
      }),
      on("resume", () => {
        setState(native.state());
        setCards(native.cards());
      }),
    ];
    return () => offs.forEach((off) => off());
  }, []);

  const running = runs.length > 0 && runs[runs.length - 1].status === "working";

  const reset = useCallback(() => dispatch({ type: "reset" }), []);

  return { state, step, cards, runs, login, running, setLogin, reset };
}

/** Installed apps, loaded after first paint and refreshed when the launcher comes back. */
export function useApps() {
  const [apps, setApps] = useState<App[] | null>(null);
  const load = useCallback(() => setTimeout(() => setApps(native.apps()), 0), []);
  useEffect(() => {
    load();
    return on("resume", load);
  }, [load]);
  return apps;
}

export function useBattery() {
  const [battery, setBattery] = useState(() => native.battery());
  useEffect(() => {
    const id = setInterval(() => setBattery(native.battery()), 60_000);
    const off = on("resume", () => setBattery(native.battery()));
    const offLive = on("battery", (b) => setBattery(b as ReturnType<typeof native.battery>));
    return () => {
      clearInterval(id);
      off();
      offLive();
    };
  }, []);
  return battery;
}

export function useNow(intervalMs = 30_000) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), intervalMs);
    const off = on("resume", () => setNow(new Date()));
    return () => {
      clearInterval(id);
      off();
    };
  }, [intervalMs]);
  return now;
}

/** The phone's media session plus the local time it arrived, for position extrapolation. */
export function useMedia() {
  const [media, setMedia] = useState<{ m: Media; at: number }>(() => ({ m: native.media(), at: Date.now() }));
  useEffect(() => {
    const off = on("media", (m: Media) => setMedia({ m, at: Date.now() }));
    native.mediaRefresh();
    return off;
  }, []);
  return media;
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
