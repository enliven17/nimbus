import { useEffect, useRef, useState } from "react";
import { useHeight } from "../../lib/useHeight";
import { AnimatePresence, m } from "motion/react";
import { Check, Loader2 } from "lucide-react";
import { APP_NAME } from "../../brand";
import { fadeUp, softSpring } from "../../lib/motion";
import { isProviderStep } from "../../lib/pure";
import type { Connect } from "../../lib/useConnect";
import { native, type InstallStep, type OrbState } from "../../native";
import type { Login } from "../../useOrb";
import Orb from "../Orb";
import ChooseAI from "./ChooseAI";
import LoginPanel from "./LoginPanel";

const STEPS = [
  { key: "linux", label: "Linux", detail: "A small system that runs only your AI" },
  { key: "ai", label: "Claude", detail: "Your AI, change it anytime" },
  { key: "account", label: "Sign in", detail: "Uses your own plan, no API key" },
];

interface Props {
  state: OrbState;
  step: InstallStep | null;
  login: Login;
  conn: Connect;
  onOpenTerminal: () => void;
}

export default function Setup({ state, step, login, conn, onOpenTerminal }: Props) {
  const { pending, connect, cancel } = conn;
  const baseInstall = state.phase === "installing" && !isProviderStep(step?.name);
  const signingIn = login.stage === "url" || login.stage === "device" || login.stage === "terminal";
  const current = state.phase === "fresh" ? -1 : baseInstall ? 0 : signingIn ? 2 : 1;
  const providers = state.providers ?? [];
  const [picking, setPicking] = useState(false);
  const claude = providers.find((p) => p.id === DEFAULT_AI);
  const startDefault = () => { if (claude) { native.haptic("confirm"); connect(claude); } };

  // Claude is the default: once Linux is ready, carry straight on into it
  const wasInstalling = useRef(false);
  useEffect(() => {
    if (baseInstall) wasInstalling.current = true;
    else if (wasInstalling.current && state.phase === "login" && !pending) {
      wasInstalling.current = false;
      startDefault();
    }
  }, [baseInstall, state.phase]);  // eslint-disable-line react-hooks/exhaustive-deps
  const choosing = current === 1 && picking;
  const name = providers.find((p) => p.id === login.provider)?.name ?? "your AI";
  const [foot, footHeight] = useHeight<HTMLDivElement>();
  // a smaller orb on short screens keeps setup on one screen at 640px tall
  const big = Math.round(Math.min(112, Math.max(72, window.innerHeight * 0.14)));

  return (
    <div className="pt-safe no-scrollbar relative mx-auto flex h-full w-full max-w-[520px] flex-col overflow-y-auto px-6" style={{ paddingBottom: "calc(var(--sab) + 12px)" }}>
      <m.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} transition={softSpring} className="mx-auto mt-4">
        <Orb size={signingIn || choosing ? 64 : big} busy={baseInstall || !!pending} live />
      </m.div>

      <m.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ ...softSpring, delay: 0.1 }} className="mt-5">
        <h1 className="text-[34px] font-normal leading-[1.08] tracking-[-0.03em]">
          {choosing ? "Choose your AI" : (<>Your phone,<br />run by your AI</>)}
        </h1>
        <p className="mt-3 text-[15px] leading-relaxed text-ink-soft">
          {choosing
            ? "Uses your own plan, no API key. You can add more later."
            : `Ask in plain words. ${APP_NAME} opens apps, sets alarms, drafts messages and pins what matters to your home screen.`}
        </p>
      </m.div>

      {!choosing && <StepList current={current} busy={baseInstall || signingIn || !!pending} step={baseInstall ? step : pending ? step : null} />}
      {choosing && (
        <div className="mt-5">
          <ChooseAI providers={providers} pending={pending} step={step} onPick={(p) => { setPicking(false); connect(p); }} />
        </div>
      )}

      <div className="min-h-5 flex-1" />

      <div ref={foot} className={signingIn ? "fixed inset-x-0 bottom-0 z-10 mx-auto w-full max-w-[520px] px-6 pt-3 transition-transform duration-200 ease-out" : ""}
        style={signingIn ? { background: "var(--bg-2)", paddingBottom: "calc(var(--sab) + 12px)", transform: "translateY(calc(-1 * max(0px, var(--ime) - var(--sab))))" } : undefined}>
      {state.error && <p role="alert" className="mb-3 rounded-2xl bg-accent/15 px-4 py-3 text-[14px] text-accent-deep">{state.error}. Check your connection and try again.</p>}
      {login.stage === "error" && <p role="alert" className="mb-3 rounded-2xl bg-accent/15 px-4 py-3 text-[14px] text-accent-deep">Sign in did not finish{login.text ? `: ${login.text}` : ""}</p>}

      <AnimatePresence mode="wait">
        {signingIn ? (
          <m.div key="login" {...fadeUp}>
            <LoginPanel login={login} name={name} onOpenTerminal={onOpenTerminal} onCancel={cancel} />
          </m.div>
        ) : current === 1 && !choosing ? (
          <m.div key="default" {...fadeUp} className="flex flex-col items-center gap-1">
            <m.button whileTap={{ scale: 0.97 }} disabled={!!pending} onClick={startDefault}
              className="flex h-14 w-full items-center justify-center gap-2.5 rounded-full bg-ink text-[16px] font-medium text-paper disabled:opacity-60">
              {pending ? "Installing Claude" : "Continue with Claude"}
            </m.button>
            {!pending && <button onClick={() => setPicking(true)} className="h-11 px-4 text-[14px] text-ink-soft">Use another AI</button>}
          </m.div>
        ) : current !== 1 ? (
          <m.button key="go" {...fadeUp} whileTap={{ scale: 0.97 }} disabled={baseInstall}
            onClick={() => { native.haptic("confirm"); native.install(); }}
            className="h-14 w-full rounded-full bg-ink text-[16px] font-medium text-paper disabled:opacity-60">
            {baseInstall ? "Setting up, about two minutes" : state.error ? "Try again" : `Set up ${APP_NAME}`}
          </m.button>
        ) : null}
      </AnimatePresence>
      </div>
      {/* keeps the page content clear of the pinned sign-in panel */}
      {signingIn && <div aria-hidden className="shrink-0" style={{ height: footHeight }} />}
    </div>
  );
}

const DEFAULT_AI = "claude";

function StepList({ current, busy, step }: { current: number; busy: boolean; step: InstallStep | null }) {
  return (
    <div className="glass mt-6 rounded-[26px] p-2 shadow-card">
      {STEPS.map((s, i) => {
        const done = i < current;
        const active = i === current;
        return (
          <div key={s.key} className={`flex items-center gap-3 rounded-[20px] px-3 py-3 ${active ? "bg-surface/80" : ""}`}>
            <div className={`grid h-8 w-8 shrink-0 place-items-center rounded-full ${done ? "bg-accent text-white" : active ? "bg-ink text-paper" : "bg-surface/70 text-ink-faint"}`}>
              {done ? <Check className="h-4 w-4" strokeWidth={2.4} /> : active && busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <span className="text-[13px]">{i + 1}</span>}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-[15px] font-medium">{s.label}</p>
              <p className="truncate text-[13px] text-ink-soft">{active && step ? stepText(step) : s.detail}</p>
            </div>
          </div>
        );
      })}
      <AnimatePresence>
        {step?.name === "download" && step.progress !== null && (
          <m.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="mx-3 mb-2 mt-1 h-1.5 overflow-hidden rounded-full bg-surface/70">
            <div className="h-full origin-left rounded-full bg-accent transition-transform duration-300 ease-out" style={{ transform: `scaleX(${step.progress / 100})` }} />
          </m.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function stepText(step: InstallStep): string {
  switch (step.name) {
    case "download": return `Downloading${step.progress !== null ? ` ${step.progress}%` : ""}`;
    case "extract": return "Unpacking";
    case "packages": return step.line ? step.line.replace(/^\(\d+\/\d+\)\s*/, "") : "Installing packages";
    case "claude": return "Installing";
    default: return "Starting";
  }
}
