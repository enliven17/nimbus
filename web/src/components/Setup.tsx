import { AnimatePresence, motion } from "motion/react";
import { Check, Loader2 } from "lucide-react";
import { useEffect, useState } from "react";
import { native, on, type InstallStep, type OrbState } from "../native";
import type { Login } from "../useOrb";
import MarbledFluidOrb from "./MarbledFluidOrb";

const STEPS: { key: string; label: string; detail: string }[] = [
  { key: "linux", label: "Linux", detail: "A small system that runs only the agent" },
  { key: "claude", label: "Claude Code", detail: "The agent that works your phone" },
  { key: "account", label: "Your Claude account", detail: "Uses your own plan, no API key" },
];

function stepIndex(state: OrbState, step: InstallStep | null): number {
  if (state.phase === "login") return 2;
  if (state.phase === "ready") return 3;
  if (state.phase !== "installing") return -1;
  return step?.name === "claude" ? 1 : 0;
}

export default function Setup({ state, step, login, onLogin }: { state: OrbState; step: InstallStep | null; login: Login; onLogin: (l: Login) => void }) {
  const [code, setCode] = useState("");
  const current = stepIndex(state, step);
  const installing = state.phase === "installing";
  const waitingBrowser = login.stage === "url";

  // Coming back from the browser with the code already copied: fill it in
  useEffect(() => {
    if (!waitingBrowser) return;
    return on("resume", () => {
      const clip = native.clipboard().trim();
      if (looksLikeCode(clip)) setCode(clip);
    });
  }, [waitingBrowser]);

  const primary = () => {
    native.haptic("confirm");
    if (state.phase === "fresh") native.install();
    else if (state.phase === "login") {
      onLogin({ stage: "idle" });
      native.login();
    }
  };

  return (
    <div className="pt-safe pb-safe no-scrollbar relative flex h-full flex-col overflow-y-auto px-6">
      <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} transition={{ type: "spring", stiffness: 200, damping: 24 }} className={`mx-auto ${waitingBrowser ? "mt-2" : "mt-6"}`}>
        <MarbledFluidOrb size={waitingBrowser ? 64 : 120} speed={installing || waitingBrowser ? 2 : 1} />
      </motion.div>

      <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1, type: "spring", stiffness: 260, damping: 28 }} className={waitingBrowser ? "mt-3" : "mt-6"}>
        <h1 className="text-[34px] font-normal leading-[1.08] tracking-[-0.03em]">Your phone,<br />run by Claude</h1>
        {!waitingBrowser && (
          <p className="mt-3 text-[15px] leading-relaxed text-ink-soft">
            Ask in plain words. Orb opens apps, sets alarms, drafts messages and pins what matters to your home screen.
          </p>
        )}
      </motion.div>

      <div className="glass mt-6 rounded-[26px] p-2 shadow-card">
        {STEPS.map((s, i) => {
          const done = i < current;
          const active = i === current;
          return (
            <div key={s.key} className={`flex items-center gap-3 rounded-[20px] px-3 py-3 ${active ? "bg-white/80" : ""}`}>
              <div className={`grid h-8 w-8 shrink-0 place-items-center rounded-full ${done ? "bg-coral text-white" : active ? "bg-ink text-white" : "bg-white/70 text-ink-faint"}`}>
                {done ? <Check className="h-4 w-4" strokeWidth={2.4} /> : active && (installing || waitingBrowser) ? <Loader2 className="h-4 w-4 animate-spin" /> : <span className="text-[13px]">{i + 1}</span>}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-[15px] font-medium">{s.label}</p>
                <p className="truncate text-[13px] text-ink-soft">{active && installing ? stepText(step) : s.detail}</p>
              </div>
            </div>
          );
        })}
        <AnimatePresence>
          {installing && step?.name === "download" && step.progress !== null && (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="mx-3 mb-2 mt-1 h-1.5 overflow-hidden rounded-full bg-white/70">
              <motion.div className="h-full rounded-full bg-coral" animate={{ width: `${step.progress}%` }} transition={{ ease: "easeOut" }} />
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <div className="min-h-5 flex-1" />

      {state.error && <p className="mb-3 rounded-2xl bg-[#ffe1d6] px-4 py-3 text-[14px] text-[#9a3a1c]">{state.error}. Check your connection and try again.</p>}
      {login.stage === "error" && <p className="mb-3 rounded-2xl bg-[#ffe1d6] px-4 py-3 text-[14px] text-[#9a3a1c]">Sign in did not finish{login.text ? `: ${login.text}` : ""}</p>}

      <AnimatePresence mode="wait">
        {waitingBrowser ? (
          <motion.div key="code" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} className="space-y-3">
            <p className="text-[14px] text-ink-soft">Finish signing in in your browser, then copy the whole code it shows (including the # in the middle) and paste it here.</p>
            {cliMessage(login.text) && <p className="rounded-2xl bg-[#ffe1d6] px-4 py-2.5 text-[13px] text-[#9a3a1c]">{cliMessage(login.text)}</p>}
            <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (code.trim()) { native.loginCode(code); setCode(""); } }}>
              <input value={code} onChange={(e) => setCode(e.target.value)} onFocus={(e) => setTimeout(() => e.target.scrollIntoView({ block: "center", behavior: "smooth" }), 300)} placeholder="Paste code" autoComplete="off"
                className="glass h-14 min-w-0 flex-1 rounded-full px-5 text-[16px] outline-none placeholder:text-ink-faint" />
              {code.trim() ? (
                <button type="submit" className="h-14 rounded-full bg-ink px-6 text-[15px] font-medium text-white">Send</button>
              ) : (
                <button type="button" onClick={() => { native.haptic(); setCode(native.clipboard().trim()); }} className="h-14 rounded-full bg-ink px-6 text-[15px] font-medium text-white">Paste</button>
              )}
            </form>
            <div className="flex gap-2">
              <button onClick={() => login.url && native.openUrl(login.url)} className="glass h-12 flex-1 rounded-full text-[14px] font-medium">Open browser again</button>
              <button onClick={() => native.cancelLogin()} className="h-12 rounded-full px-5 text-[14px] text-ink-soft">Cancel</button>
            </div>
          </motion.div>
        ) : (
          <motion.button key="go" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} whileTap={{ scale: 0.97 }}
            disabled={installing} onClick={primary}
            className="h-14 w-full rounded-full bg-ink text-[16px] font-medium text-white disabled:opacity-60">
            {installing ? "Setting up, about two minutes" : state.phase === "login" ? "Connect Claude" : state.error ? "Try again" : "Set up Orb"}
          </motion.button>
        )}
      </AnimatePresence>
    </div>
  );
}

/** The CLI's own complaint about a pasted code, if its last output has one. */
function cliMessage(text?: string) {
  const m = text?.match(/✘\s*([^✘]+?)(?:ctrl\+|$)/);
  return m ? m[1].trim() : "";
}

function looksLikeCode(s: string) {
  return s.length >= 16 && s.length <= 512 && !/\s/.test(s) && !s.startsWith("http");
}

function stepText(step: InstallStep | null): string {
  switch (step?.name) {
    case "download": return `Downloading${step.progress !== null ? ` ${step.progress}%` : ""}`;
    case "extract": return "Unpacking";
    case "packages": return step.line ? step.line.replace(/^\(\d+\/\d+\)\s*/, "") : "Installing packages";
    case "claude": return "Installing Claude Code";
    default: return "Starting";
  }
}
