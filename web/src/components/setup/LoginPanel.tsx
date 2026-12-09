import { m } from "motion/react";
import { Copy, ExternalLink, Loader2, SquareTerminal } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { copyText } from "../../lib/clipboard";
import { fadeUp } from "../../lib/motion";
import { looksLikeCode, looksLikeFullCode } from "../../lib/pure";
import { toast } from "../../lib/toast";
import { native, on } from "../../native";
import type { Login } from "../../useOrb";

interface Props {
  login: Login;
  /** Display name of the provider signing in. */
  name: string;
  onOpenTerminal: () => void;
  /** Stops the sign-in; also resets local state since not every flow reports a cancel. */
  onCancel: () => void;
}

/** The middle of a sign-in: paste a code, show a device code, or point at the Terminal. */
export default function LoginPanel({ login, name, onOpenTerminal, onCancel }: Props) {
  if (login.stage === "url") return <CodeEntry url={login.url} text={login.text} onCancel={onCancel} />;
  if (login.stage === "device") return <DeviceCode url={login.url} code={login.code} name={name} onCancel={onCancel} />;
  if (login.stage === "terminal") {
    return (
      <m.div {...fadeUp} className="space-y-3">
        <p className="text-[14px] text-ink-soft">{`Sign in to ${name} in the Terminal, then come back and tap Done.`}</p>
        <button onClick={onOpenTerminal} className="flex h-14 w-full items-center justify-center gap-2 rounded-full bg-ink text-[15px] font-medium text-paper">
          <SquareTerminal className="h-[18px] w-[18px]" />
          Open Terminal
        </button>
        <CancelRow onCancel={onCancel} />
      </m.div>
    );
  }
  return null;
}

function DeviceCode({ url, code, name, onCancel }: { url: string; code: string; name: string; onCancel: () => void }) {
  const copy = async () => {
    native.haptic("confirm");
    toast((await copyText(code)) ? "Code copied" : "Could not copy, type it in instead");
  };
  return (
    <m.div {...fadeUp} className="space-y-3">
      <p className="text-[14px] text-ink-soft">{`Enter this code on the ${name} sign-in page. This screen moves on by itself once you are in.`}</p>
      <div className="glass flex items-center justify-between gap-3 rounded-[26px] py-3 pl-6 pr-3">
        <p className="select-all font-mono text-[30px] font-medium tracking-[0.12em]" aria-label={`Code ${code.split("").join(" ")}`}>{code}</p>
        <button onClick={copy} className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-ink text-paper" aria-label="Copy code">
          <Copy className="h-[18px] w-[18px]" />
        </button>
      </div>
      <button onClick={() => native.openUrl(url)} className="flex h-14 w-full items-center justify-center gap-2 rounded-full bg-ink text-[15px] font-medium text-paper">
        <ExternalLink className="h-[18px] w-[18px]" />
        Open sign-in page
      </button>
      <CancelRow onCancel={onCancel} />
    </m.div>
  );
}

function CodeEntry({ url, text, onCancel }: { url: string; text?: string; onCancel: () => void }) {
  const [code, setCode] = useState("");
  const [sending, setSending] = useState(false);

  // The CLI prints progress while it checks the code; only a new error line means the attempt failed
  const error = cliMessage(text);
  const errorAtSend = useRef(error);
  useEffect(() => {
    if (error && error !== errorAtSend.current) setSending(false);
  }, [error]);
  // Safety net, so the field never stays locked if native goes quiet
  useEffect(() => {
    if (!sending) return;
    const id = setTimeout(() => setSending(false), 30_000);
    return () => clearTimeout(id);
  }, [sending]);

  const send = (value = code) => {
    const v = value.trim();
    if (!v || sending) return;
    native.haptic("confirm");
    setCode(v);
    errorAtSend.current = error;
    setSending(true);
    native.loginCode(v);
  };

  const fill = (value: string) => {
    const v = value.trim();
    setCode(v);
    if (looksLikeFullCode(v)) send(v);
  };

  // Coming back from the browser with the code already copied: fill it in and send it
  useEffect(
    () =>
      on("resume", () => {
        const clip = native.clipboard().trim();
        if (looksLikeCode(clip)) fill(clip);
      }),
    [],
  );

  return (
    <m.div {...fadeUp} className="space-y-3">
      <p className="text-[14px] text-ink-soft">Finish signing in in your browser, then copy the whole code it shows (including the # in the middle) and paste it here.</p>
      {!sending && cliMessage(text) && <p role="alert" className="rounded-2xl bg-accent/15 px-4 py-2.5 text-[13px] text-accent-deep">{cliMessage(text)}</p>}
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); send(); }}>
        <input value={code} onChange={(e) => setCode(e.target.value)} onPaste={(e) => { e.preventDefault(); fill(e.clipboardData.getData("text")); }}
          disabled={sending} placeholder="Paste code" autoComplete="off" aria-label="Sign-in code"
          className="glass h-14 min-w-0 flex-1 rounded-full px-5 text-[16px] outline-none placeholder:text-ink-faint disabled:opacity-60" />
        {sending ? (
          <span role="status" className="flex h-14 items-center gap-2 rounded-full bg-ink px-5 text-[15px] font-medium text-paper">
            <Loader2 className="h-4 w-4 animate-spin" />
            Signing in…
          </span>
        ) : code.trim() ? (
          <button type="submit" className="h-14 rounded-full bg-ink px-6 text-[15px] font-medium text-paper">Send</button>
        ) : (
          <button type="button" onClick={() => fill(native.clipboard())} className="h-14 rounded-full bg-ink px-6 text-[15px] font-medium text-paper">Paste</button>
        )}
      </form>
      <div className="flex gap-2">
        <button onClick={() => native.openUrl(url)} disabled={sending} className="glass h-12 flex-1 rounded-full text-[14px] font-medium disabled:opacity-50">Open browser again</button>
        <button onClick={onCancel} className="h-12 rounded-full px-5 text-[14px] text-ink-soft">Cancel</button>
      </div>
    </m.div>
  );
}

function CancelRow({ onCancel }: { onCancel: () => void }) {
  return (
    <button onClick={onCancel} className="h-11 w-full rounded-full text-[14px] text-ink-soft">
      Cancel
    </button>
  );
}

/** The CLI's own complaint about a pasted code, if its last output has one. */
function cliMessage(text?: string) {
  const m = text?.match(/✘\s*([^✘]+?)(?:ctrl\+|$)/);
  return m ? m[1].trim() : "";
}
