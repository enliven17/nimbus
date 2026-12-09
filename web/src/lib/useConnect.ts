import { useEffect, useRef, useState } from "react";
import { native, type OrbState, type Provider } from "../native";
import type { Login } from "../useOrb";

/** If a sign-in is abandoned, go back to an AI that still works so the launcher keeps answering. */
function restoreWorking(except: string | null) {
  const list = native.providers();
  if (list.some((p) => p.selected && p.connected)) return;
  const back = list.find((p) => p.connected && p.id !== except && p.login !== "none");
  if (back) native.selectProvider(back.id);
}

/** Install if needed, then sign in, for whichever provider the user picked. */
export function useConnect(state: OrbState, login: Login, setLogin: (l: Login) => void) {
  const [pending, setPending] = useState<string | null>(null);
  const sawInstall = useRef(false);

  // Once the CLI finishes installing, continue straight into sign-in
  useEffect(() => {
    if (!pending) return;
    if (state.phase === "installing") {
      sawInstall.current = true;
      return;
    }
    if (!sawInstall.current) return;
    sawInstall.current = false;
    const p = state.providers?.find((x) => x.id === pending);
    if (p?.installed && !p.connected) native.login(pending);
    else if (!p?.installed) {
      setPending(null);
      restoreWorking(pending);
    } else setPending(null);
  }, [state, pending]);

  useEffect(() => {
    if (login.stage === "done") setPending(null);
    if (login.stage === "error") {
      setPending(null);
      restoreWorking(login.provider);
    }
  }, [login]);

  const connect = (p: Provider) => {
    native.haptic("confirm");
    setLogin({ stage: "idle" });
    if (p.connected) return native.selectProvider(p.id);
    setPending(p.id);
    if (p.installed) native.login(p.id);
    else native.installProvider(p.id);
  };

  const cancel = () => {
    native.cancelLogin();
    setLogin({ stage: "idle" });
    restoreWorking(pending);
    setPending(null);
  };

  return { pending, connect, cancel };
}

export type Connect = ReturnType<typeof useConnect>;
