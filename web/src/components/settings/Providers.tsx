import { Loader2 } from "lucide-react";
import { sortProviders } from "../../lib/pure";
import ProviderLogo from "../ProviderLogo";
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
  if (p.connected) return (p.selected ? "In use" : "Connected") + where;
  return (p.installed ? "Not connected" : p.maker) + where;
}

/** Every AI with its status: switch, connect or disconnect. */
export default function Providers({ state, step, login, conn, onTerminal }: Props) {
  const { pending, connect, cancel } = conn;
  const list = sortProviders(state.providers ?? []);
  const signingIn = login.stage === "url" || login.stage === "device" || login.stage === "terminal";
  const name = list.find((p) => p.id === login.provider)?.name ?? "your AI";

  const action = (p: Provider) => {
    if (p.connected && !p.selected) return { label: "Use", run: () => connect(p) };
    if (!p.connected) return { label: "Connect", run: () => connect(p) };
    return { label: "Disconnect", run: () => { native.haptic("reject"); native.signOut(p.id); } };
  };

  return (
    <Section title="Your AI">
      {list.map((p, i) => {
        const busy = p.id === pending;
        const a = action(p);
        return (
          <div key={p.id}>
            {i > 0 && <Divider />}
            <div className="flex items-center gap-3 py-2.5 pl-4 pr-2.5">
              <ProviderLogo id={p.id} name={p.name} />
              <span className="min-w-0 flex-1">
                <span className="block text-[15px]">{p.name}</span>
                <span className={`block truncate text-[12px] ${p.selected && p.connected ? "text-accent-deep" : "text-ink-soft"}`}>{status(p, busy, step)}</span>
              </span>
              {busy ? (
                <Loader2 className="mr-3 h-4 w-4 animate-spin text-accent" aria-label="Working" />
              ) : (
                <button onClick={a.run} disabled={!!pending} className={`h-9 rounded-full px-3.5 text-[13px] font-medium disabled:opacity-40 ${a.label === "Disconnect" ? "text-ink-soft" : "bg-ink text-paper"}`}>
                  {a.label}
                </button>
              )}
            </div>
          </div>
        );
      })}
      {signingIn && (
        <div className="border-t border-ink/5 p-4">
          <LoginPanel login={login} name={name} onOpenTerminal={onTerminal} onCancel={cancel} />
        </div>
      )}
      {login.stage === "error" && <p role="alert" className="border-t border-ink/5 px-4 py-3 text-[13px] text-accent-deep">Sign in did not finish{login.text ? `: ${login.text}` : ""}</p>}
    </Section>
  );
}
