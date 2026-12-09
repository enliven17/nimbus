import { CREATURES } from "../../ascii";
import { setPrefs, usePrefs } from "../../lib/prefs";
import { THEMES } from "../../lib/theme";
import { native } from "../../native";
import { Section } from "./ui";

const chip = (on: boolean) => `h-10 shrink-0 rounded-full px-4 text-[14px] ${on ? "bg-ink text-paper" : "bg-ink/5"}`;

export default function Appearance() {
  const prefs = usePrefs();
  const pick = (patch: Parameters<typeof setPrefs>[0]) => {
    native.haptic();
    setPrefs(patch);
  };
  return (
    <>
      <Section title="Theme">
        <div className="grid grid-cols-3 gap-2 p-3">
          {THEMES.map((t) => (
            <button key={t.id} aria-pressed={prefs.theme === t.id} onClick={() => pick({ theme: t.id })}
              className={`flex flex-col items-center gap-1.5 rounded-[18px] py-2.5 ${prefs.theme === t.id ? "bg-ink/5 ring-2 ring-accent" : ""}`}>
              <span aria-hidden className="relative h-11 w-11 overflow-hidden rounded-full border border-ink/10" style={{ background: t.bg[1] }}>
                <span className="absolute inset-2.5 rounded-full" style={{ background: `linear-gradient(135deg, ${t.accent}, ${t.accent2})` }} />
              </span>
              <span className="text-[13px]">{t.label}</span>
            </button>
          ))}
        </div>
      </Section>
      <Section title="Background">
        <div className="no-scrollbar flex gap-2 overflow-x-auto p-3">
          {CREATURES.map((c) => (
            <button key={c.id} aria-pressed={prefs.background === c.id} onClick={() => pick({ background: c.id })} className={chip(prefs.background === c.id)}>
              {c.label}
            </button>
          ))}
          <button aria-pressed={prefs.background === "gradient"} onClick={() => pick({ background: "gradient" })} className={chip(prefs.background === "gradient")}>
            Gradient
          </button>
        </div>
      </Section>
    </>
  );
}
