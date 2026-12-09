import { Bell, Hand, Home, SquareTerminal } from "lucide-react";
import { useMemo, useState } from "react";
import { APP_NAME } from "../../brand";
import { useNotifications, usePhoneControl } from "../../lib/live";
import { setPrefs, usePrefs, type UsageView } from "../../lib/prefs";
import type { Connect } from "../../lib/useConnect";
import { native, type App, type InstallStep, type OrbState } from "../../native";
import type { Login } from "../../useOrb";
import AppIcon from "../AppIcon";
import { useDock } from "../home/Dock";
import DockPicker from "../home/DockPicker";
import Sheet from "../Sheet";
import { findBot } from "../../lib/bots";
import Appearance from "./Appearance";
import Providers from "./Providers";
import { Choice, Divider, Row, Section, SettingRow, Toggle } from "./ui";
import VoiceSection from "./VoiceSection";
import MemorySection from "./MemorySection";
import RoutinesSection from "./RoutinesSection";
import WidgetsSection from "./WidgetsSection";

interface Props {
  open: boolean;
  onClose: () => void;
  onTerminal: () => void;
  state: OrbState;
  step: InstallStep | null;
  login: Login;
  conn: Connect;
  apps: App[] | null;
  onPickBot: () => void;
}

const USAGE: { id: UsageView; label: string }[] = [
  { id: "both", label: "Both" },
  { id: "session", label: "5 hour only" },
  { id: "week", label: "Weekly only" },
  { id: "off", label: "Off" },
];

export default function SettingsSheet({ open, onClose, onTerminal, state, step, login, conn, apps, onPickBot }: Props) {
  const prefs = usePrefs();
  const { access } = useNotifications();
  const control = usePhoneControl();
  const isDefault = open && native.isDefaultLauncher();
  const bot = findBot(prefs.bot);
  const claude = state.providers?.find((p) => p.selected)?.id === "claude";
  return (
    <Sheet open={open} onClose={onClose} scrim label="Settings" header={<h2 className="px-5 pb-1 pt-3 text-[22px] tracking-[-0.02em]">Settings</h2>}>
      <div className="no-scrollbar overflow-y-auto px-4" style={{ paddingBottom: "calc(max(var(--sab), var(--ime)) + 20px)" }}>
        <Providers state={state} step={step} login={login} conn={conn} onTerminal={onTerminal} />
        <Section title="Nimbus Bots">
          <SettingRow label={bot?.name ?? APP_NAME} hint={bot ? bot.vibe : "Just your AI, no persona"}>
            <button onClick={() => { native.haptic(); onPickBot(); }} className="h-9 rounded-full bg-ink px-4 text-[13px] font-medium text-paper">Change</button>
          </SettingRow>
        </Section>
        <Section title="Sending">
          <DontAsk />
        </Section>
        <Section title="You">
          <SettingRow label="Your name" hint={`${APP_NAME} uses it to say hello`}>
            <input value={prefs.name} onChange={(e) => setPrefs({ name: e.target.value.slice(0, 40), nameAsked: true })} placeholder="Optional" aria-label="Your name"
              className="h-9 w-36 rounded-full bg-ink/5 px-3.5 text-[14px] outline-none placeholder:text-ink-faint" />
          </SettingRow>
        </Section>
        <Appearance />
        <DockSection apps={apps} />
        <WidgetsSection />
        {claude && (
          <Section title="Claude usage">
            <p className="px-4 pb-2 pt-3 text-[13px] text-ink-soft">Show your plan limits on the home screen</p>
            <Choice label="Claude usage" value={prefs.usage} options={USAGE} onChange={(usage) => setPrefs({ usage })} />
          </Section>
        )}
        <VoiceSection open={open} />
        <MemorySection />
        <RoutinesSection />
        <Section title="Phone">
          <Row icon={<Bell className="h-[18px] w-[18px]" />} label="Notifications and music" value={access ? "On" : "Off"} onClick={() => native.mediaAccess()} />
          <Divider />
          <Row icon={<Hand className="h-[18px] w-[18px]" />} label="Phone control" value={control ? "On" : "Off"} onClick={() => native.openPhoneControl()} />
          <p className="px-4 pb-3 text-[12px] leading-snug text-ink-soft">{`Lets ${APP_NAME} tap and type in your apps when you ask, like sending a message. Find ${APP_NAME} phone control in the list and turn it on.`}</p>
          <Divider />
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

function DockSection({ apps }: { apps: App[] | null }) {
  const dock = useDock(apps);
  const [slot, setSlot] = useState<number | null>(null);
  const byPkg = useMemo(() => new Map((apps ?? []).map((a) => [a.pkg, a])), [apps]);
  return (
    <Section title="Dock">
      <p className="px-4 pt-3 text-[13px] text-ink-soft">Tap a spot to choose its app. You can also long press the dock on the home screen.</p>
      <div className="grid grid-cols-5 gap-1 p-3">
        {Array.from({ length: 5 }, (_, i) => {
          const app = byPkg.get(dock[i] ?? "");
          return (
            <button key={i} onClick={() => setSlot(i)} aria-label={app ? `Change ${app.label}` : "Choose an app"} className="grid aspect-square place-items-center rounded-[16px] active:bg-ink/5">
              {app ? <AppIcon app={app} size={42} /> : <span className="h-[42px] w-[42px] rounded-[13px] border-[1.5px] border-dashed border-ink/20" />}
            </button>
          );
        })}
      </div>
      <DockPicker slot={slot} apps={apps} dock={dock} onClose={() => setSlot(null)} />
    </Section>
  );
}

/** Off (default): Nimbus shows who, which number and the text before any message goes out. */
function DontAsk() {
  const [on, setOn] = useState(() => native.dontAsk());
  return (
    <SettingRow label="Don't ask before sending" hint={on ? "Messages go out right away" : "You confirm each message first"}>
      <Toggle on={on} label="Don't ask before sending" onChange={(v) => { native.setDontAsk(v); setOn(v); }} />
    </SettingRow>
  );
}
