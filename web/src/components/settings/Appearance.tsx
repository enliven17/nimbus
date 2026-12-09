import { AnimatePresence, m } from "motion/react";
import { ChevronDown } from "lucide-react";
import { useState } from "react";
import { CREATURES } from "../../ascii";
import { spring } from "../../lib/motion";
import { setPrefs, usePrefs } from "../../lib/prefs";
import { albumTheme, resolveTheme, THEME_CHOICES, type ThemeId } from "../../lib/theme";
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
        <ThemePicker theme={prefs.theme} onPick={(theme) => pick({ theme })} />
      </Section>
      <Section title="Background">
        <BackgroundPicker value={prefs.background} onPick={(background) => pick({ background })} />
        <SettingRow label="Move with music" hint="The background pulses to what's playing. Sound is analysed on the phone only, never recorded or sent anywhere. Android asks for microphone access the first time.">
          <Toggle on={prefs.moveWithMusic} label="Move with music" onChange={(moveWithMusic) => setPrefs({ moveWithMusic })} />
        </SettingRow>
        <p className="px-4 pt-2 text-[15px]">Icon size</p>
        <Choice label="Icon size" value={prefs.iconSize} options={[{ id: "small", label: "Small" }, { id: "medium", label: "Medium" }, { id: "large", label: "Large" }]} onChange={(iconSize) => setPrefs({ iconSize })} />
        <SettingRow label="Themed dock icons" hint="Dock and notification icons in your theme colours, for apps that support it">
          <Toggle on={prefs.themedIcons} label="Themed dock icons" onChange={(themedIcons) => setPrefs({ themedIcons })} />
        </SettingRow>
      </Section>
    </>
  );
}

const preview = (id: ThemeId) => (id === "album" ? albumTheme(["#ff9a62", "#7b4dff"]) : resolveTheme(id));

function Swatch({ id, size }: { id: ThemeId; size: number }) {
  const t = preview(id);
  return (
    <span aria-hidden className="relative shrink-0 overflow-hidden rounded-full border border-ink/10" style={{ width: size, height: size, background: t.bg[1] }}>
      <span className="absolute rounded-full" style={{ inset: size * 0.23, background: `linear-gradient(135deg, ${t.accent}, ${t.accent2})` }} />
    </span>
  );
}

/** Collapsed to the current theme; tap to open the full grid. */
function ThemePicker({ theme, onPick }: { theme: ThemeId; onPick: (id: ThemeId) => void }) {
  const [open, setOpen] = useState(false);
  const current = THEME_CHOICES.find((c) => c.id === theme)?.label ?? "";
  return (
    <>
      <button onClick={() => { native.haptic(); setOpen(!open); }} aria-expanded={open}
        className="flex w-full items-center gap-3 px-4 py-3 text-left text-[15px] active:bg-ink/5">
        <Swatch id={theme} size={28} />
        <span className="flex-1">{current}</span>
        <ChevronDown className={`h-4 w-4 text-ink-faint transition-transform duration-300 ${open ? "rotate-180" : ""}`} />
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <m.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={spring} className="overflow-hidden">
            <div className="grid grid-cols-[repeat(auto-fill,minmax(84px,1fr))] gap-2 border-t border-ink/5 p-3">
              {THEME_CHOICES.map(({ id, label }) => (
                <button key={id} aria-pressed={theme === id} onClick={() => onPick(id)}
                  className={`flex flex-col items-center gap-1.5 rounded-[18px] py-2.5 ${theme === id ? "bg-ink/5 ring-2 ring-accent" : ""}`}>
                  <Swatch id={id} size={44} />
                  <span className="text-[13px]">{label}</span>
                </button>
              ))}
            </div>
          </m.div>
        )}
      </AnimatePresence>
      {theme === "album" && <p className="px-4 pb-3 text-[12px] text-ink-soft">Colours follow the cover of what's playing, and Peach when nothing is.</p>}
    </>
  );
}

const BACKGROUNDS = [...CREATURES.map((c) => ({ id: c.id, label: c.label })), { id: "gradient", label: "Gradient" }, { id: "flow", label: "Flowing gradient" }, { id: "solid", label: "Solid" }];

/** Collapsed to the current choice, like the theme picker, so Settings stays short. */
function BackgroundPicker({ value, onPick }: { value: string; onPick: (id: string) => void }) {
  const [open, setOpen] = useState(false);
  const current = BACKGROUNDS.find((b) => b.id === value)?.label ?? value;
  return (
    <>
      <button onClick={() => { native.haptic(); setOpen(!open); }} aria-expanded={open}
        className="flex w-full items-center gap-3 px-4 py-3 text-left text-[15px] active:bg-ink/5">
        <span className="flex-1">{current}</span>
        <ChevronDown className={`h-4 w-4 text-ink-faint transition-transform duration-300 ${open ? "rotate-180" : ""}`} />
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <m.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={spring} className="overflow-hidden">
            <div className="flex flex-wrap gap-2 border-t border-ink/5 p-3">
              {BACKGROUNDS.map((b) => (
                <button key={b.id} aria-pressed={value === b.id} onClick={() => onPick(b.id)} className={chip(value === b.id)}>{b.label}</button>
              ))}
            </div>
          </m.div>
        )}
      </AnimatePresence>
    </>
  );
}
