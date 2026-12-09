import { Mic } from "lucide-react";
import { useEffect, useState } from "react";
import { APP_NAME } from "../../brand";
import { setPrefs, usePrefs } from "../../lib/prefs";
import { native, on, type WakeState } from "../../native";
import { Divider, Row, Section, SettingRow, Toggle } from "./ui";

/** Native state, refreshed by its event and whenever we come back from the system settings. */
function useVoiceState(open: boolean) {
  const [wake, setWake] = useState<WakeState | null>(() => native.wakeState());
  const [assistant, setAssistant] = useState(false);
  useEffect(() => {
    if (!open) return;
    const read = () => setAssistant(native.isAssistant());
    read();
    const offResume = on("resume", read);
    const offWake = on("wake", (w: WakeState) => setWake(w));
    return () => {
      offResume();
      offWake();
    };
  }, [open]);
  return { wake, assistant };
}

export function wakeHint(w: WakeState): string {
  if (w.progress !== null) return `Downloading the voice model, ${w.progress}%`;
  if (w.error) return w.error;
  const base = "Listens only on home or while charging. Works offline, audio never leaves the phone.";
  return w.ready ? base : `${base} Turning it on downloads about 40 MB.`;
}

export default function VoiceSection({ open }: { open: boolean }) {
  const prefs = usePrefs();
  const { wake, assistant } = useVoiceState(open);
  return (
    <Section title="Voice">
      <SettingRow label="Read replies aloud">
        <Toggle on={prefs.readAloud} label="Read replies aloud" onChange={(readAloud) => setPrefs({ readAloud })} />
      </SettingRow>
      {wake && (
        <>
          <Divider />
          <SettingRow label={`Hey ${APP_NAME}`} hint={wakeHint(wake)}>
            <Toggle on={wake.enabled || wake.progress !== null} label={`Hey ${APP_NAME}`} onChange={(v) => native.setWake(v)} />
          </SettingRow>
          <Divider />
          <Row icon={<Mic className="h-[18px] w-[18px]" />} label={`Use ${APP_NAME} as your assistant`} value={assistant ? "On" : "Not set"}
            onClick={() => native.openAssistantSettings()} />
        </>
      )}
    </Section>
  );
}
