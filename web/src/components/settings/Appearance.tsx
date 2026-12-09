import { CREATURES } from "../../ascii";
import { setPrefs, usePrefs } from "../../lib/prefs";
import { albumTheme, resolveTheme, THEME_CHOICES } from "../../lib/theme";
import { native } from "../../native";
import { Choice, Section, SettingRow, Toggle } from "./ui";

const chip = (on: boolean) => `h-10 rounded-full px-4 text-[14px] ${on ? "bg-ink text-paper" : "bg-ink/5"}`;

export default function Appearance() {
  const prefs = usePrefs();
  const pick = (patch: Parameters<typeof setPrefs>[0]) => {
    native.haptic();
    setPrefs(patch);
  };
  return (
    <>
      <Section title="Theme">
        <div className="grid grid-cols-[repeat(auto-fill,minmax(84px,1fr))] gap-2 p-3">
          {THEME_CHOICES.map(({ id, label }) => {
            const t = id === "album" ? albumTheme(["#ff9a62", "#7b4dff"]) : resolveTheme(id);
            return (
              <button key={id} aria-pressed={prefs.theme === id} onClick={() => pick({ theme: id })}
                className={`flex flex-col items-center gap-1.5 rounded-[18px] py-2.5 ${prefs.theme === id ? "bg-ink/5 ring-2 ring-accent" : ""}`}>
                <span aria-hidden className="relative h-11 w-11 overflow-hidden rounded-full border border-ink/10" style={{ background: t.bg[1] }}>
                  <span className="absolute inset-2.5 rounded-full" style={{ background: `linear-gradient(135deg, ${t.accent}, ${t.accent2})` }} />
                </span>
                <span className="text-[13px]">{label}</span>
              </button>
            );
          })}
        </div>
        {prefs.theme === "album" && <p className="px-4 pb-3 text-[12px] text-ink-soft">Colours follow the cover of what's playing, and Peach when nothing is.</p>}
      </Section>
      <Section title="Background">
        <div className="flex flex-wrap gap-2 p-3">
          {CREATURES.map((c) => (
            <button key={c.id} aria-pressed={prefs.background === c.id} onClick={() => pick({ background: c.id })} className={chip(prefs.background === c.id)}>
              {c.label}
            </button>
          ))}
          <button aria-pressed={prefs.background === "gradient"} onClick={() => pick({ background: "gradient" })} className={chip(prefs.background === "gradient")}>
            Gradient
          </button>
          <button aria-pressed={prefs.background === "solid"} onClick={() => pick({ background: "solid" })} className={chip(prefs.background === "solid")}>
            Solid
          </button>
        </div>
        <SettingRow label="Move with music" hint="The background pulses to what's playing. Sound is analysed on the phone only, never recorded or sent anywhere. Android asks for microphone access the first time.">
          <Toggle on={prefs.moveWithMusic} label="Move with music" onChange={(moveWithMusic) => setPrefs({ moveWithMusic })} />
        </SettingRow>
        <p className="px-4 pt-2 text-[15px]">Icon size</p>
        <Choice label="Icon size" value={prefs.iconSize} options={[{ id: "small", label: "Small" }, { id: "medium", label: "Medium" }, { id: "large", label: "Large" }]} onChange={(iconSize) => setPrefs({ iconSize })} />
        <SettingRow label="Themed dock icons" hint="Dock icons in your theme colours, for apps that support it">
          <Toggle on={prefs.themedIcons} label="Themed dock icons" onChange={(themedIcons) => setPrefs({ themedIcons })} />
        </SettingRow>
      </Section>
    </>
  );
}
