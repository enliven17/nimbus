import { AnimatePresence, m } from "motion/react";
import { ChevronDown, Loader2 } from "lucide-react";
import { useState } from "react";
import { spring } from "../../lib/motion";
import { sortProviders } from "../../lib/pure";
import type { Connect } from "../../lib/useConnect";
import { native, type InstallStep, type OrbState, type Provider } from "../../native";
import type { Login } from "../../useOrb";
import LoginPanel from "../setup/LoginPanel";
import { Divider, Section } from "./ui";

interface Props {
  state: OrbState;
  step: InstallStep | null;
  login: Login;
  conn: Connect;
  onTerminal: () => void;
}

function status(p: Provider, busy: boolean, step: InstallStep | null) {
  if (busy) return step?.name === p.id ? step.line ?? "Installing" : "Signing in";
  const where = p.interactive ? ", opens in terminal" : "";
  // On-device models always name the model they run
  const model = p.download ? `, ${p.maker.split(",")[0]}` : "";
  if (p.connected) return (p.selected ? "In use" : "Connected") + model + where;
  return (p.installed ? "Not connected" : p.maker) + where;
}

/** The AI in use, with the others tucked under "Other AIs". */
export default function Providers({ state, step, login, conn, onTerminal }: Props) {
  const { pending, connect, cancel } = conn;
  const list = sortProviders(state.providers ?? []);
  const active = list.find((p) => p.selected) ?? list.find((p) => p.id === "claude") ?? list[0];
  const others = list.filter((p) => p !== active);
  const [open, setOpen] = useState(false);
  const expanded = open || (!!pending && pending !== active?.id);
  const signingIn = login.stage === "url" || login.stage === "device" || login.stage === "terminal";
  const name = list.find((p) => p.id === login.provider)?.name ?? "your AI";

  const row = (p: Provider) => <ProviderRow key={p.id} p={p} busy={p.id === pending} disabled={!!pending} step={step} onConnect={() => connect(p)} />;

  return (
    <Section title="Your AI">
      {active && row(active)}
      {others.length > 0 && (
        <>
          <Divider />
          <button onClick={() => { native.haptic(); setOpen(!expanded); }} aria-expanded={expanded}
            className="flex w-full items-center justify-between px-4 py-3 text-left text-[15px] active:bg-ink/5">
            Other AIs
            <ChevronDown className={`h-4 w-4 text-ink-faint transition-transform duration-300 ${expanded ? "rotate-180" : ""}`} />
          </button>
          <AnimatePresence initial={false}>
            {expanded && (
              <m.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={spring} className="overflow-hidden">
                {others.map((p) => (
                  <div key={p.id}><Divider />{row(p)}</div>
                ))}
              </m.div>
            )}
          </AnimatePresence>
        </>
      )}
      {signingIn && (
        <div className="border-t border-ink/5 p-4">
          <LoginPanel login={login} name={name} onOpenTerminal={onTerminal} onCancel={cancel} />
        </div>
      )}
      {login.stage === "error" && <p role="alert" className="border-t border-ink/5 px-4 py-3 text-[13px] text-accent-deep">Sign in did not finish{login.text ? `: ${login.text}` : ""}</p>}
    </Section>
  );
}

function ProviderRow({ p, busy, disabled, step, onConnect }: { p: Provider; busy: boolean; disabled: boolean; step: InstallStep | null; onConnect: () => void }) {
  // Big downloads need a second, explicit tap
  const [confirm, setConfirm] = useState(false);
  const action = p.connected && !p.selected
    ? { label: "Use", run: onConnect }
    : !p.connected && p.download && !confirm
      ? { label: "Get", run: () => setConfirm(true) }
      : !p.connected
        ? { label: p.download ? `Download ${p.download}` : "Connect", run: () => { setConfirm(false); onConnect(); } }
      : { label: "Disconnect", run: () => { native.haptic("reject"); native.signOut(p.id); } };
  return (
    <div className="flex items-center gap-3 py-2 pl-4 pr-3">
      <span className="min-w-0 flex-1">
        <span className="block text-[15px]">{p.name}</span>
        <span className={`block truncate text-[12px] ${p.selected && p.connected ? "text-accent-deep" : "text-ink-soft"}`}>{status(p, busy, step)}</span>
      </span>
      {busy ? (
        <Loader2 className="mr-3 h-4 w-4 animate-spin text-accent" aria-label="Working" />
      ) : (
        <button onClick={action.run} disabled={disabled} className={`h-8 rounded-full px-3 text-[12px] font-medium disabled:opacity-40 ${action.label === "Disconnect" ? "text-ink-soft" : "bg-ink text-paper"}`}>
          {action.label}
        </button>
      )}
    </div>
  );
}
