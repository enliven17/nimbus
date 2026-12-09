import { ChevronRight } from "lucide-react";
import type { ReactNode } from "react";
import { native } from "../../native";

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-5">
      <h3 className="px-1 text-[15px] font-medium">{title}</h3>
      <div className="mt-2 overflow-hidden rounded-[24px] bg-surface/75">{children}</div>
    </section>
  );
}

export const Divider = () => <div className="mx-4 h-px bg-ink/5" />;

export function Row({ icon, label, value, onClick }: { icon: ReactNode; label: string; value?: string; onClick: () => void }) {
  return (
    <button onClick={() => { native.haptic(); onClick(); }} className="flex w-full items-center gap-3 px-4 py-4 text-left active:bg-ink/5">
      <span className="text-ink-soft">{icon}</span>
      <span className="flex-1 text-[15px]">{label}</span>
      {value && <span className="text-[14px] text-ink-faint">{value}</span>}
      <ChevronRight className="h-4 w-4 text-ink-faint" />
    </button>
  );
}

export function Toggle({ on, onChange, label }: { on: boolean; onChange: (on: boolean) => void; label: string }) {
  return (
    <button role="switch" aria-checked={on} aria-label={label} onClick={() => { native.haptic(); onChange(!on); }}
      className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${on ? "bg-accent" : "bg-ink/15"}`}>
      <span className={`absolute left-0.5 top-0.5 h-6 w-6 rounded-full bg-white shadow transition-transform ${on ? "translate-x-5" : ""}`} />
    </button>
  );
}

/** A row with a label, an optional subtitle and a control on the right. */
export function SettingRow({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <div className="flex items-center gap-3 px-4 py-3">
      <span className="min-w-0 flex-1">
        <span className="block text-[15px]">{label}</span>
        {hint && <span className="mt-0.5 block text-[12px] leading-snug text-ink-soft">{hint}</span>}
      </span>
      {children}
    </div>
  );
}

/** Small segmented choice that wraps instead of scrolling sideways. */
export function Choice<T extends string>({ value, options, onChange, label }: { value: T; options: { id: T; label: string }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-1.5 px-4 pb-3">
      {options.map((o) => (
        <button key={o.id} role="radio" aria-checked={value === o.id} onClick={() => { native.haptic(); onChange(o.id); }}
          className={`h-9 rounded-full px-3.5 text-[13px] ${value === o.id ? "bg-ink text-paper" : "bg-ink/5"}`}>
          {o.label}
        </button>
      ))}
    </div>
  );
}
