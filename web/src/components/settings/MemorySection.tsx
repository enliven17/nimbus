import { X } from "lucide-react";
import { APP_NAME } from "../../brand";
import { useMemory } from "../../lib/live";
import { native } from "../../native";
import { Divider, Section, SettingRow, Toggle } from "./ui";

/** What the AI remembers about you, shared by every bot and AI. */
export default function MemorySection() {
  const { on, facts } = useMemory();
  return (
    <Section title="Memory">
      <SettingRow label="Remember things" hint={`${APP_NAME} keeps short facts you share, on this phone, and every AI and bot uses them`}>
        <Toggle on={on} label="Remember things" onChange={(v) => native.setMemoryOn(v)} />
      </SettingRow>
      {facts.map((f) => (
        <div key={f.id}>
          <Divider />
          <div className="flex items-center gap-3 px-4 py-3">
            <span className="min-w-0 flex-1 text-[14px] leading-snug">{f.text}</span>
            <button aria-label={`Forget ${f.text}`} onClick={() => { native.haptic(); native.forgetFact(f.id); }} className="grid h-8 w-8 shrink-0 place-items-center rounded-full active:bg-ink/5">
              <X className="h-4 w-4 text-ink-faint" />
            </button>
          </div>
        </div>
      ))}
      {facts.length === 0 ? (
        <p className="px-4 pb-3 text-[13px] text-ink-soft">Nothing yet. Tell your AI something like "remember I'm vegetarian".</p>
      ) : (
        <>
          <Divider />
          <button onClick={() => { native.haptic("reject"); native.clearMemory(); }} className="w-full px-4 py-3.5 text-left text-[15px] text-red-500 active:bg-ink/5">Forget everything</button>
        </>
      )}
    </Section>
  );
}
