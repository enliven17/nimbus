import { useEffect, useRef, type ReactNode } from "react";
import { CREATURES } from "../../ascii";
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
  return (
    <>
      <Strip>
        {THEME_CHOICES.map(({ id, label }) => (
          <button key={id} aria-pressed={theme === id} onClick={() => onPick(id)} data-on={theme === id || undefined}
            className={`flex w-[76px] shrink-0 snap-start flex-col items-center gap-1.5 rounded-[18px] py-2.5 ${theme === id ? "bg-ink/5 ring-2 ring-accent" : ""}`}>
            <Swatch id={id} size={44} />
            <span className="text-[13px]">{label}</span>
          </button>
        ))}
      </Strip>
      {theme === "album" && <p className="px-4 pb-3 text-[12px] text-ink-soft">Colours follow the cover of what's playing, and Peach when nothing is.</p>}
    </>
  );
}

const BACKGROUNDS = [...CREATURES.map((c) => ({ id: c.id, label: c.label })), { id: "gradient", label: "Gradient" }, { id: "flow", label: "Flowing gradient" }, { id: "solid", label: "Solid" }];

/** One scrollable row: every choice stays visible without making Settings tall. */
function BackgroundPicker({ value, onPick }: { value: string; onPick: (id: string) => void }) {
  return (
    <Strip>
      {BACKGROUNDS.map((b) => (
        <button key={b.id} aria-pressed={value === b.id} onClick={() => onPick(b.id)} data-on={value === b.id || undefined}
          className={`${chip(value === b.id)} shrink-0 snap-start whitespace-nowrap`}>{b.label}</button>
      ))}
    </Strip>
  );
}

/** Horizontal row that starts scrolled to the selected item; the faded right edge shows there is more. */
function Strip({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const row = ref.current;
    const on = row?.querySelector<HTMLElement>("[data-on]");
    // scrollLeft only: scrollIntoView would also scroll the Settings sheet itself
    if (row && on) row.scrollLeft = on.offsetLeft - (row.clientWidth - on.offsetWidth) / 2;
  }, []);
  return (
    <div ref={ref} className="no-scrollbar flex snap-x gap-2 overflow-x-auto p-3"
      style={{ maskImage: "linear-gradient(90deg, #000 85%, transparent)", WebkitMaskImage: "linear-gradient(90deg, #000 85%, transparent)" }}>
      {children}
    </div>
  );
}
