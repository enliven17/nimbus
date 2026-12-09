import { Home, SquareTerminal } from "lucide-react";
import { APP_NAME } from "../../brand";
import { setPrefs, usePrefs } from "../../lib/prefs";
import { native, type InstallStep, type OrbState } from "../../native";
import type { Connect } from "../../lib/useConnect";
import type { Login } from "../../useOrb";
import Sheet from "../Sheet";
import Appearance from "./Appearance";
import Providers from "./Providers";
import { Divider, Row, Section, Toggle } from "./ui";
import WidgetsSection from "./WidgetsSection";

interface Props {
  open: boolean;
  onClose: () => void;
  onTerminal: () => void;
  state: OrbState;
  step: InstallStep | null;
  login: Login;
  conn: Connect;
}

export default function SettingsSheet({ open, onClose, onTerminal, state, step, login, conn }: Props) {
  const prefs = usePrefs();
  const isDefault = open && native.isDefaultLauncher();
  return (
    <Sheet open={open} onClose={onClose} scrim label="Settings" header={<h2 className="px-5 pb-1 pt-3 text-[22px] tracking-[-0.02em]">Settings</h2>}>
      <div className="no-scrollbar overflow-y-auto px-4" style={{ paddingBottom: "calc(var(--sab) + 20px)" }}>
        <Providers state={state} step={step} login={login} conn={conn} onTerminal={onTerminal} />
        <Appearance />
        <WidgetsSection />
        <Section title="Voice">
          <div className="flex items-center gap-3 px-4 py-3.5">
            <span className="flex-1 text-[15px]">Read replies aloud</span>
            <Toggle on={prefs.readAloud} label="Read replies aloud" onChange={(readAloud) => setPrefs({ readAloud })} />
          </div>
        </Section>
        <Section title="Phone">
          <Row icon={<Home className="h-[18px] w-[18px]" />} label="Default home app" value={isDefault ? APP_NAME : "Not set"} onClick={() => native.makeDefaultLauncher()} />
          <Divider />
          <Row icon={<SquareTerminal className="h-[18px] w-[18px]" />} label="Terminal" onClick={onTerminal} />
        </Section>
        <p className="mt-4 px-1 text-[12px] text-ink-faint">
          {`${APP_NAME} runs your AI's command line app in a small Linux system on this phone. Your own plan pays for it, and nothing goes through our servers.`}
        </p>
      </div>
    </Sheet>
  );
}
